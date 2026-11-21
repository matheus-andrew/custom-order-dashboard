import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import pg from "pg";

if (process.env.NEON_BRANCH_ID !== "br-spring-feather-ao41g4go") throw new Error("Expected the isolated Ledger staging branch.");
const url = process.env.LEDGER_MIGRATION_URL;
if (!url || new URL(url).hostname.includes("-pooler")) throw new Error("A direct staging connection is required.");
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("begin");
  const sql = (await readFile(new URL("../supabase/migrations/20261121010000_idempotent_stock_purchases.sql", import.meta.url), "utf8"))
    .replace(/\bto authenticated\b/gi, "to ledger_runtime");
  await client.query(sql);
  const { rows: [owner] } = await client.query(`select b.owner_user_id as profile_id, m.id as material_id
    from public.businesses b join public.material_items m on m.business_id = b.id limit 1`);
  if (!owner) throw new Error("A staging business with a material is required.");
  await client.query("select set_config('ledger.profile_id', $1, true)", [owner.profile_id]);
  const request = randomUUID();
  const args = [request, owner.material_id, 2, 1000, "test supplier", "2026-11-21", "test"];
  const call = "select public.record_material_stock_purchase_once($1,$2,$3,$4,$5,$6,$7) as id";
  const { rows: [before] } = await client.query("select available_quantity from public.material_stock_balances where material_item_id = $1", [owner.material_id]);
  const { rows: [first] } = await client.query(call, args);
  const { rows: [second] } = await client.query(call, args);
  const { rows: [after] } = await client.query("select available_quantity from public.material_stock_balances where material_item_id = $1", [owner.material_id]);
  if (first.id !== second.id || Number(after.available_quantity) !== Number(before?.available_quantity ?? 0) + 2) throw new Error("Retry changed stock more than once.");
  await client.query("savepoint mismatch");
  try {
    await client.query(call, [request, owner.material_id, 3, 1000, "test supplier", "2026-11-21", "test"]);
    throw new Error("Changed draft was accepted.");
  } catch (error) {
    if (error.code !== "P0001") throw error;
    await client.query("rollback to savepoint mismatch");
  }
  await client.query("select set_config('ledger.profile_id', $1, true)", [randomUUID()]);
  await client.query("savepoint outsider");
  try {
    await client.query(call, args);
    throw new Error("Outsider retry was accepted.");
  } catch (error) {
    if (error.code !== "P0001") throw error;
    await client.query("rollback to savepoint outsider");
  }
  await client.query("savepoint legacy_outsider");
  try {
    await client.query("select public.record_material_stock_purchase($1, 1, 1)", [owner.material_id]);
    throw new Error("Outsider was accepted by the existing stock function.");
  } catch (error) {
    if (error.code !== "P0001") throw error;
    await client.query("rollback to savepoint legacy_outsider");
  }
  console.log("Identical retry, changed draft, stock balance, and owner access passed; transaction rolled back.");
} finally {
  await client.query("rollback");
  await client.end();
}
