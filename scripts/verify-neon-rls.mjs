import pg from "pg";

if (process.env.NEON_BRANCH_ID !== "br-spring-feather-ao41g4go") {
  throw new Error("This check needs the Ledger migration staging branch");
}
const admin = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED });
const runtime = new pg.Client({ connectionString: process.env.LEDGER_DATABASE_URL });
await admin.connect();
await runtime.connect();
let staff;
try {
  const { rows: [owner] } = await admin.query(`
    select b.id as business_id, b.owner_user_id as profile_id, m.id as material_id
    from public.businesses b join public.material_items m on m.business_id = b.id
    join public.profiles p on p.id = b.owner_user_id
    where p.neon_user_id is not null order by b.created_at limit 1
  `);
  ({ rows: [staff] } = await admin.query(`
    insert into public.profiles (id, email) values (gen_random_uuid(), 'ledger-rls-' || gen_random_uuid() || '@example.invalid')
    returning id
  `));
  const visible = async (id) => {
    await runtime.query("begin");
    try {
      await runtime.query("select set_config('ledger.profile_id', $1, true)", [id]);
      const { rows: [facts] } = await runtime.query(`
        select public.business_role($1) as role,
        (select count(*)::int from public.projects where business_id = $1) as projects
      `, [owner.business_id]);
      return facts;
    } finally {
      await runtime.query("rollback");
    }
  };
  const outsider = await visible(staff.id);
  if (outsider.role !== null || outsider.projects) throw new Error("Cross-business access allowed");
  await admin.query("insert into public.business_members (business_id, user_id, role) values ($1, $2, 'staff')", [owner.business_id, staff.id]);
  const member = await visible(staff.id);
  const ownerView = await visible(owner.profile_id);
  if (member.role !== "staff" || ownerView.role !== "owner" || !member.projects) throw new Error("Membership roles were lost");
  console.log("Outsider, staff and owner project visibility passed.");
  await runtime.query("begin");
  await runtime.query("select set_config('ledger.profile_id', $1, true)", [staff.id]);
  try {
    await runtime.query("select public.record_material_stock_purchase($1, 1, 1)", [owner.material_id]);
    throw new Error("Unexpected staff stock write");
  } catch (error) {
    if (error.code !== "P0001") throw error;
  } finally {
    await runtime.query("rollback");
  }
  console.log("Owner-only stock RPC denied staff.");
} finally {
  if (staff) {
    await admin.query("delete from public.business_members where user_id = $1", [staff.id]);
    await admin.query("delete from public.profiles where id = $1", [staff.id]);
  }
  await Promise.allSettled([runtime.end(), admin.end()]);
}

