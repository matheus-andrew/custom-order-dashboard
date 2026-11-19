import { readFile, readdir } from "node:fs/promises";
import pg from "pg";

const url = process.env.LEDGER_MIGRATION_URL;
const expectedHost = process.env.LEDGER_MIGRATION_HOST;
if (!url || !expectedHost || new URL(url).hostname !== expectedHost || expectedHost.includes("-pooler")) {
  throw new Error("Set the expected migration branch host and its direct connection URL.");
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("begin");
  await client.query(`
    select pg_advisory_xact_lock(817520516);
    create schema if not exists ledger_private;
    create table if not exists ledger_private.schema_migrations (name text primary key);
    do $$ begin
      create role ledger_runtime nologin;
    exception when duplicate_object then null;
    end $$;
    create or replace function ledger_private.profile_id() returns uuid language sql stable
      as $$ select nullif(current_setting('ledger.profile_id', true), '')::uuid $$;
  `);
  const { rows: applied } = await client.query("select name from ledger_private.schema_migrations");
  const directory = new URL("../supabase/migrations/", import.meta.url);
  const files = (await readdir(directory)).filter((file) => /^\d+_.+\.sql$/.test(file)).sort();
  for (const file of files) {
    if (applied.some(({ name }) => name === file)) continue;
    let sql = await readFile(new URL(file, directory), "utf8");
    sql = sql.replace(/\bauth\.uid\(\)/g, "ledger_private.profile_id()")
      .replace(/\bto authenticated\b/gi, "to ledger_runtime");
    if (file === "20260503000000_initial_schema.sql") {
      sql = sql.replace(" references auth.users(id) on delete cascade", "")
        .replace(/create or replace function public\.handle_new_user\(\)[\s\S]*?for each row execute function public\.handle_new_user\(\);/, "");
    }
    if (file === "20260503010000_create_business_rpc.sql") {
      sql = sql.replace(/  insert into public\.profiles \(id, email\)[\s\S]*?set email = excluded\.email;/, `
  if not exists (select 1 from public.profiles where id = current_user_id) then
    raise exception 'Profile required';
  end if;`);
    }
    if (/\bauth\./.test(sql)) throw new Error("Unported Supabase identity dependency in " + file);
    await client.query(sql);
    await client.query("insert into ledger_private.schema_migrations values ($1)", [file]);
  }
  await client.query(`
    alter table public.profiles add column if not exists neon_user_id text unique;
    create or replace function ledger_private.resolve_profile(provider_id text, verified_email text)
    returns uuid language plpgsql security definer set search_path = pg_catalog
    as $$ declare profile uuid; begin
      if exists (select 1 from ledger_private.account_deletions where account_deletions.provider_id = resolve_profile.provider_id) then
        raise exception 'ACCOUNT_DELETION_PENDING';
      end if;
      if not exists (select 1 from neon_auth."user" where id::text = provider_id) then return null; end if;
      select id into profile from public.profiles where neon_user_id = provider_id;
      if profile is not null then return profile; end if;
      if verified_email is null then return null; end if;
      if exists (select 1 from public.profiles where lower(email) = lower(verified_email)) then
        raise exception 'This email requires an account migration';
      end if;
      insert into public.profiles (id, email, neon_user_id)
      values (gen_random_uuid(), verified_email, provider_id)
      on conflict (neon_user_id) do update set neon_user_id = excluded.neon_user_id
      returning id into profile;
      return profile;
    end $$;
    revoke all on function ledger_private.resolve_profile(text, text) from public;
    grant execute on function ledger_private.resolve_profile(text, text) to ledger_runtime;
    revoke all on all functions in schema public from public;
    grant usage on schema public, ledger_private to ledger_runtime;
    grant execute on all functions in schema public to ledger_runtime;
    grant select, insert, update, delete on all tables in schema public to ledger_runtime;
    revoke insert, update, delete on public.profiles from ledger_runtime;
  `);
  await client.query("commit");
  console.log(`Neon schema ready. Applied ${files.length - applied.length} migrations.`);
} catch (error) {
  await client.query("rollback");
  console.error(error.code ?? error.name, error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}

