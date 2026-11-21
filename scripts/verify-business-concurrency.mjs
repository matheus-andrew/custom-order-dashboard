import { randomUUID } from "node:crypto";
import pg from "pg";

if (process.env.NEON_BRANCH_ID !== "br-little-wave-aotczksf") throw new Error("Expected the disposable stock retry branch.");
const url = process.env.LEDGER_MIGRATION_URL;
if (!url || new URL(url).hostname.includes("-pooler")) throw new Error("A direct disposable-branch connection is required.");

async function createBusinessOnce(client, profileId, requestId, name, type) {
  await client.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`${profileId}:${requestId}:business-create`]);
  const { rows: existing } = await client.query(
    "select id, name, business_type from public.businesses where id=$1 and owner_user_id=$2 for update",
    [requestId, profileId],
  );
  if (existing[0]) {
    if (existing[0].name !== name || existing[0].business_type !== type) throw new Error("REQUEST_ID_REUSED");
    return existing[0].id;
  }
  const { rows: [business] } = await client.query(
    "insert into public.businesses (id, owner_user_id, name, business_type, currency) values ($1,$2,$3,$4,'IDR') returning id",
    [requestId, profileId, name, type],
  );
  await client.query("insert into public.business_members (business_id, user_id, role) values ($1,$2,'owner')", [business.id, profileId]);
  const { rows: [plan] } = await client.query("select id from public.plans where slug='free' limit 1");
  if (plan) await client.query("insert into public.subscriptions (business_id, plan_id, status) values ($1,$2,'active')", [business.id, plan.id]);
  return business.id;
}

const admin = new pg.Client({ connectionString: url });
const first = new pg.Client({ connectionString: url });
const second = new pg.Client({ connectionString: url });
await Promise.all([admin.connect(), first.connect(), second.connect()]);
try {
  const { rows: [owner] } = await admin.query("select owner_user_id from public.businesses limit 1");
  if (!owner) throw new Error("A disposable business owner is required.");
  const requestId = randomUUID();
  const name = `Codex concurrent business ${requestId.slice(0, 8)}`;
  await Promise.all([first.query("begin"), second.query("begin")]);
  await Promise.all([
    first.query("select set_config('ledger.profile_id', $1, true)", [owner.owner_user_id]),
    second.query("select set_config('ledger.profile_id', $1, true)", [owner.owner_user_id]),
  ]);

  const result1 = await createBusinessOnce(first, owner.owner_user_id, requestId, name, "atelier");
  let settled = false;
  const retry = createBusinessOnce(second, owner.owner_user_id, requestId, name, "atelier").then(
    (value) => { settled = true; return value; },
    (error) => { settled = true; throw error; },
  );
  await new Promise((resolve) => setTimeout(resolve, 400));
  if (settled) throw new Error("The second request did not wait for the first transaction.");
  await first.query("commit");
  const result2 = await retry;
  await second.query("commit");
  const { rows: [counts] } = await admin.query(`
    select
      (select count(*)::int from public.businesses where id=$1 and owner_user_id=$2) as businesses,
      (select count(*)::int from public.business_members where business_id=$1 and user_id=$2) as memberships,
      (select count(*)::int from public.subscriptions where business_id=$1) as subscriptions
  `, [requestId, owner.owner_user_id]);
  if (result1 !== result2 || counts.businesses !== 1 || counts.memberships !== 1 || counts.subscriptions > 1) {
    throw new Error("Concurrent retry produced duplicate business setup rows.");
  }

  console.log("Concurrent requests serialized, returned one business ID, and created one owner membership on the disposable branch.");
} finally {
  await Promise.allSettled([first.query("rollback"), second.query("rollback")]);
  await Promise.all([admin.end(), first.end(), second.end()]);
}
