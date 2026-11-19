import { readFile } from "node:fs/promises";
import pg from "pg";

const [snapshotFile] = process.argv.slice(2);
const url = process.env.LEDGER_MIGRATION_URL;
if (!snapshotFile || !url || new URL(url).hostname !== process.env.LEDGER_MIGRATION_HOST) {
  throw new Error("Pass the snapshot and an explicitly identified migration host.");
}
const snapshot = await readFile(snapshotFile, "utf8");
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("begin");
  await client.query("select pg_advisory_xact_lock(817520516)");
  const { rows: columns } = await client.query(`
    select table_name, array_agg(column_name::text order by ordinal_position) as fields
    from information_schema.columns where table_schema = 'public' and is_generated = 'NEVER'
    group by table_name
  `);
  const { rows: dependencies } = await client.query(`
    select child.relname as child, parent.relname as parent
    from pg_constraint fk
    join pg_class child on child.oid = fk.conrelid
    join pg_class parent on parent.oid = fk.confrelid
    where fk.contype = 'f' and child.relnamespace = 'public'::regnamespace
      and parent.relnamespace = 'public'::regnamespace and child.oid <> parent.oid
  `);
  const quote = (name) => '"' + name.replaceAll('"', '""') + '"';
  const data = JSON.parse(snapshot);
  const pending = new Map(columns.filter(({ table_name }) => table_name in data)
    .map(({ table_name, fields }) => [table_name, fields]));
  for (const [table, rows] of Object.entries(data)) {
    if (!pending.has(table) && rows.length) throw new Error("Missing target table: " + table);
  }
  for (const table of pending.keys()) {
    const { rows } = await client.query("select count(*)::int as total from public." + quote(table));
    if (table !== "plans" && rows[0].total) throw new Error("Target already contains rows in " + table);
  }
  await client.query("delete from public.plans");
  while (pending.size) {
    const ready = [...pending.keys()].filter((table) => !dependencies.some(
      ({ child, parent }) => child === table && pending.has(parent) && data[parent].length,
    ));
    if (!ready.length) throw new Error("Cyclic foreign keys in snapshot");
    for (const table of ready) {
      const fields = pending.get(table).filter((field) => data[table].some((row) => field in row));
      const target = "public." + quote(table);
      if (data[table].length) {
        const names = fields.map(quote).join(", ");
        const sourceColumns = new Set(data[table].flatMap(Object.keys));
        const { rows: targetColumns } = await client.query(
          "select column_name from information_schema.columns where table_schema = 'public' and table_name = $1",
          [table],
        );
        for (const { column_name } of targetColumns) sourceColumns.delete(column_name);
        if (sourceColumns.size) throw new Error("Missing source columns in " + table + ": " + [...sourceColumns].join(", "));
        const source = "select " + names + " from jsonb_populate_recordset(null::"
          + target + ", $1::jsonb -> $2)";
        await client.query("insert into " + target + " (" + names + ") select " + names
          + " from jsonb_populate_recordset(null::" + target + ", $1::jsonb -> $2)", [snapshot, table]);
        const { rows: [check] } = await client.query(
          "select exists (select to_jsonb(s) from (" + source + ") s except all "
          + "select to_jsonb(t) from (select " + names + " from " + target + ") t) as mismatch",
          [snapshot, table],
        );
        if (check.mismatch) throw new Error("Imported values differ in " + table);
      }
      const { rows } = await client.query("select count(*)::int as total from " + target);
      if (rows[0].total !== data[table].length) throw new Error("Count mismatch for " + table);
      console.log(table + ": " + rows[0].total);
      pending.delete(table);
    }
  }
  await client.query("commit");
} catch (error) {
  await client.query("rollback");
  console.error("Import rolled back:", error.code ?? error.name, error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
