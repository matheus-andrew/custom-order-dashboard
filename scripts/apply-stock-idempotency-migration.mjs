import { readFile } from "node:fs/promises";
import pg from "pg";

const migrationName = "20261121010000_idempotent_stock_purchases.sql";
const applyRequested = process.argv.includes("--apply");
if (process.argv.slice(2).some((argument) => argument !== "--apply")) {
  throw new Error("The only supported option is --apply.");
}

const url = process.env.LEDGER_MIGRATION_URL;
const expectedHost = process.env.LEDGER_MIGRATION_HOST;
let actualHost;
try {
  actualHost = url ? new URL(url).hostname : "";
} catch {
  throw new Error("LEDGER_MIGRATION_URL must be a valid direct Neon connection URL.");
}
if (!url || !expectedHost || actualHost !== expectedHost || expectedHost.includes("-pooler")) {
  throw new Error("Set the intended direct Neon host and matching migration URL.");
}

const client = new pg.Client({ connectionString: url });
let connected = false;
try {
  await client.connect();
  connected = true;
  await client.query(applyRequested ? "begin" : "begin read only");
  if (applyRequested) await client.query("select pg_advisory_xact_lock(817520516)");

  const { rows: [prerequisites] } = await client.query(`
    select
      to_regclass('ledger_private.schema_migrations') is not null as has_migration_registry,
      to_regrole('ledger_runtime') is not null as has_runtime_role,
      to_regclass('public.material_stock_purchases') is not null as has_purchase_table,
      to_regprocedure('public.record_material_stock_purchase(uuid,numeric,numeric,text,date,text)') is not null as has_purchase_function,
      to_regprocedure('public.business_role(uuid)') is not null as has_business_role_function
  `);
  if (Object.values(prerequisites).some((value) => value !== true)) {
    throw new Error("Database prerequisites are missing. Review the branch schema history before choosing a setup path.");
  }

  const { rows: [migration] } = await client.query(
    "select exists(select 1 from ledger_private.schema_migrations where name = $1) as applied",
    [migrationName],
  );
  const { rows: [objects] } = await client.query(`
    select
      exists (
        select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'material_stock_purchases' and column_name = 'request_id'
      ) as has_request_id,
      to_regclass('public.material_stock_purchases_request_id_idx') is not null as has_request_index,
      to_regprocedure('public.record_material_stock_purchase_once(uuid,uuid,numeric,numeric,text,date,text)') is not null as has_once_function
  `);
  const featureInstalled = objects.has_request_id && objects.has_request_index && objects.has_once_function;
  const featurePartiallyInstalled = objects.has_request_id || objects.has_request_index || objects.has_once_function;

  if (migration.applied) {
    if (!featureInstalled) throw new Error("Migration registry and stock retry objects disagree; stop for manual review.");
    await client.query("commit");
    console.log("Stock idempotency migration is already installed on " + actualHost + ".");
  } else if (featurePartiallyInstalled) {
    throw new Error("Stock retry objects exist without a migration record; stop for manual review.");
  } else if (!applyRequested) {
    await client.query("rollback");
    console.log("Read-only preflight passed for " + actualHost + ". Rerun with --apply only after approval for this database target.");
  } else {
    let sql = await readFile(new URL("../supabase/migrations/" + migrationName, import.meta.url), "utf8");
    sql = sql.replace(/\bto authenticated\b/gi, "to ledger_runtime");
    await client.query(sql);
    await client.query("insert into ledger_private.schema_migrations (name) values ($1)", [migrationName]);

    const { rows: [verification] } = await client.query(`
      select
        exists (
          select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'material_stock_purchases' and column_name = 'request_id'
        ) as has_request_id,
        to_regclass('public.material_stock_purchases_request_id_idx') is not null as has_request_index,
        to_regprocedure('public.record_material_stock_purchase_once(uuid,uuid,numeric,numeric,text,date,text)') is not null as has_once_function,
        exists(select 1 from ledger_private.schema_migrations where name = $1) as recorded
    `, [migrationName]);
    if (!verification.has_request_id || !verification.has_request_index || !verification.has_once_function || !verification.recorded) {
      throw new Error("Post-migration verification failed; the transaction will be rolled back.");
    }

    await client.query("commit");
    console.log("Applied " + migrationName + " to " + actualHost + ".");
  }
} catch (error) {
  if (connected) {
    try {
      await client.query("rollback");
    } catch {
      // A failed connection or committed transaction has nothing left to roll back.
    }
  }
  console.error(error instanceof Error ? error.message : "Stock migration failed.");
  process.exitCode = 1;
} finally {
  if (connected) await client.end();
}
