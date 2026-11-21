import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import pg from "pg";

if (process.env.NEON_BRANCH_ID !== "br-little-wave-aotczksf") throw new Error("Expected the disposable stock test branch.");
const url = process.env.LEDGER_MIGRATION_URL;
if (!url || new URL(url).hostname.includes("-pooler")) throw new Error("A direct test-branch connection is required.");
const [admin, first, second] = Array.from({ length: 3 }, () => new pg.Client({ connectionString: url }));
await Promise.all([admin.connect(), first.connect(), second.connect()]);
try {
  const sql = (await readFile(new URL("../supabase/migrations/20261121010000_idempotent_stock_purchases.sql", import.meta.url), "utf8"))
    .replace(/\bto authenticated\b/gi, "to ledger_runtime");
  const { rows: [migration] } = await admin.query("select to_regprocedure('public.record_material_stock_purchase_once(uuid,uuid,numeric,numeric,text,date,text)') is not null as installed");
  if (!migration.installed) await admin.query(sql);
  const { rows: [owner] } = await admin.query(`select b.owner_user_id as profile_id, m.id as material_id
    from public.businesses b join public.material_items m on m.business_id = b.id limit 1`);
  if (!owner) throw new Error("A test business with a material is required.");
  const { rows: [before] } = await admin.query("select available_quantity from public.material_stock_balances where material_item_id = $1", [owner.material_id]);
  const request = randomUUID();
  const args = [request, owner.material_id, 2, 1000, "concurrency test", "2026-11-21", "test"];
  const call = "select public.record_material_stock_purchase_once($1,$2,$3,$4,$5,$6,$7) as id";
  await Promise.all([first.query("begin"), second.query("begin")]);
  await Promise.all([first.query("select set_config('ledger.profile_id', $1, true)", [owner.profile_id]), second.query("select set_config('ledger.profile_id', $1, true)", [owner.profile_id])]);
  const { rows: [result1] } = await first.query(call, args);
  const concurrent = second.query(call, args);
  let settled = false;
  void concurrent.then(() => { settled = true; }, () => { settled = true; });
  await new Promise((resolve) => setTimeout(resolve, 500));
  if (settled) throw new Error("The second request did not wait for the first transaction.");
  await first.query("commit");
  const { rows: [result2] } = await concurrent;
  await second.query("commit");
  const { rows: [after] } = await admin.query("select available_quantity from public.material_stock_balances where material_item_id = $1", [owner.material_id]);
  const { rows: [count] } = await admin.query("select count(*)::int as n from public.material_stock_purchases where request_id = $1", [request]);
  if (result1.id !== result2.id || count.n !== 1 || Number(after.available_quantity) !== Number(before?.available_quantity ?? 0) + 2) throw new Error("Concurrent retry produced an inconsistent result.");
  console.log("Concurrent requests waited, returned the same purchase, and increased stock exactly once on the disposable branch.");
} finally {
  await Promise.allSettled([first.query("rollback"), second.query("rollback")]);
  await Promise.allSettled([admin.end(), first.end(), second.end()]);
}
