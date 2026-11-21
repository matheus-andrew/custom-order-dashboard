import { randomUUID } from "node:crypto";
import pg from "pg";

if (process.env.NEON_BRANCH_ID !== "br-spring-feather-ao41g4go") throw new Error("Expected the isolated Ledger migration staging branch.");
const url = process.env.LEDGER_MIGRATION_URL;
if (!url || new URL(url).hostname.includes("-pooler")) throw new Error("A direct staging connection is required.");

async function createBusinessOnce(client, profileId, requestId, name, type) {
  const lockKey = `${profileId}:${requestId}:business-create`;
  await client.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [lockKey]);
  const { rows: existing } = await client.query(
    "select id, name, business_type from public.businesses where id=$1 and owner_user_id=$2 for update",
    [requestId, profileId],
  );
  if (existing[0]) {
    if (existing[0].name !== name || existing[0].business_type !== type) throw new Error("REQUEST_ID_REUSED");
    return existing[0].id;
  }
  const profile = await client.query("select id from public.profiles where id=$1", [profileId]);
  if (!profile.rows.length) throw new Error("Profile not found.");
  const { rows: [business] } = await client.query(
    "insert into public.businesses (id, owner_user_id, name, business_type, currency) values ($1,$2,$3,$4,'IDR') returning id",
    [requestId, profileId, name, type],
  );
  await client.query("insert into public.business_members (business_id, user_id, role) values ($1,$2,'owner')", [business.id, profileId]);
  const { rows: [plan] } = await client.query("select id from public.plans where slug='free' limit 1");
  if (plan) await client.query("insert into public.subscriptions (business_id, plan_id, status) values ($1,$2,'active')", [business.id, plan.id]);
  return business.id;
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("begin");
  const { rows: [owner] } = await client.query("select owner_user_id from public.businesses limit 1");
  if (!owner) throw new Error("A staging business owner is required.");
  await client.query("select set_config('ledger.profile_id', $1, true)", [owner.owner_user_id]);

  const requestId = randomUUID();
  const name = `Codex idempotency ${requestId.slice(0, 8)}`;
  const before = await client.query("select count(*)::int as total from public.businesses where owner_user_id=$1", [owner.owner_user_id]);
  const first = await createBusinessOnce(client, owner.owner_user_id, requestId, name, "atelier");
  const retry = await createBusinessOnce(client, owner.owner_user_id, requestId, name, "atelier");
  if (first !== retry) throw new Error("An identical retry returned another business ID.");
  const after = await client.query("select count(*)::int as total from public.businesses where owner_user_id=$1", [owner.owner_user_id]);
  const membership = await client.query("select count(*)::int as total from public.business_members where business_id=$1 and user_id=$2", [first, owner.owner_user_id]);
  const subscription = await client.query("select count(*)::int as total from public.subscriptions where business_id=$1", [first]);
  if (Number(after.rows[0].total) !== Number(before.rows[0].total) + 1 || Number(membership.rows[0].total) !== 1 || Number(subscription.rows[0].total) > 1) {
    throw new Error("Retry created duplicate business setup rows.");
  }

  try {
    await createBusinessOnce(client, owner.owner_user_id, requestId, `${name} changed`, "atelier");
    throw new Error("Changed details reused the existing request ID.");
  } catch (error) {
    if (error.message !== "REQUEST_ID_REUSED") throw error;
  }

  console.log("Identical retry returned the original business, changed details were rejected, and the transaction will roll back.");
} finally {
  await client.query("rollback");
  await client.end();
}
