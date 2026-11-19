import pg from "pg";

const url = new URL(process.env.DATABASE_URL_UNPOOLED);
if (url.hostname !== process.env.LEDGER_MIGRATION_HOST) throw new Error("Unexpected database host");
url.searchParams.set("sslmode", "verify-full");
const admin = new pg.Client({ connectionString: url.href });
const app = new pg.Client({ connectionString: process.env.LEDGER_DATABASE_URL });
await admin.connect();
try {
  const { rows } = await admin.query(`
    update public.profiles p set neon_user_id = u.id::text
    from neon_auth."user" u
    where lower(p.email) = lower(u.email)
      and (p.neon_user_id is null or p.neon_user_id = u.id::text)
    returning p.id
  `);
  const { rows: [counts] } = await admin.query(
    "select count(*)::int as total, count(neon_user_id)::int as linked from public.profiles",
  );
  if (counts.total !== counts.linked) throw new Error("Unmapped profiles remain");
  console.log("Mapped profiles:", counts.linked);
  await app.connect();
  const visible = async (id) => {
    await app.query("begin");
    try {
      await app.query("select set_config('ledger.profile_id', $1, true)", [id]);
      const { rows: [facts] } = await app.query(`
        select (select count(*)::int from public.businesses) as businesses,
               (select count(*)::int from public.projects) as projects,
               (select sum(quoted_amount)::text from public.projects) as quoted_total
      `);
      return facts;
    } finally {
      await app.query("rollback");
    }
  };
  const anonymous = await visible("");
  if (anonymous.businesses !== 0 || anonymous.projects !== 0) throw new Error("Anonymous role saw private rows");
  console.log("Anonymous restriction passed.");
  for (const profile of rows) console.log("Mapped profile read:", await visible(profile.id));
} catch (error) {
  console.error("Account mapping or runtime check failed:", error.code ?? error.name, error.message);
  process.exitCode = 1;
} finally {
  await Promise.allSettled([admin.end(), app.end()]);
}
