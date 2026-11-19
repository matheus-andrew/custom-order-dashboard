create table ledger_private.account_deletions (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null unique,
  profile_id uuid not null unique,
  businesses jsonb not null,
  requested_at timestamptz not null default now()
);

revoke all on ledger_private.account_deletions from public, ledger_runtime;

create function ledger_private.owned_businesses_for_deletion()
returns jsonb
language sql stable security definer set search_path = pg_catalog
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by id), '[]'::jsonb)
  from public.businesses where owner_user_id = ledger_private.profile_id()
$$;

create function ledger_private.prepare_account_deletion(expected_businesses jsonb, expected_provider text)
returns uuid
language plpgsql security definer set search_path = pg_catalog
as $$
declare
  current_profile uuid := ledger_private.profile_id();
  provider text;
  owned jsonb;
  request_id uuid;
begin
  select neon_user_id into provider from public.profiles
    where id = current_profile for update;
  if provider is null or provider is distinct from expected_provider then return null; end if;
  if not exists (select 1 from neon_auth."user" where id::text = provider) then return null; end if;

  if exists (select 1 from ledger_private.account_deletions where profile_id = current_profile) then
    return null;
  end if;

  perform 1 from public.businesses where owner_user_id = current_profile order by id for update;
  owned := ledger_private.owned_businesses_for_deletion();
  if owned is distinct from expected_businesses then return null; end if;

  insert into ledger_private.account_deletions (provider_id, profile_id, businesses)
    values (provider, current_profile, owned) returning id into request_id;
  return request_id;
end
$$;

create function ledger_private.guard_pending_business_owner()
returns trigger
language plpgsql security definer set search_path = pg_catalog
as $$
begin
  perform 1 from public.profiles where id = new.owner_user_id for key share;
  if exists (select 1 from ledger_private.account_deletions where profile_id = new.owner_user_id) then
    raise exception 'ACCOUNT_DELETION_PENDING';
  end if;
  return new;
end
$$;

create trigger prevent_ownership_during_account_deletion
before insert or update of owner_user_id on public.businesses
for each row execute function ledger_private.guard_pending_business_owner();

create function ledger_private.finish_account_deletion(request_id uuid)
returns boolean
language plpgsql security definer set search_path = pg_catalog
as $$
declare
  request ledger_private.account_deletions%rowtype;
  owned_ids uuid[];
begin
  select * into request from ledger_private.account_deletions where id = request_id for update;
  if not found then return true; end if;
  if exists (select 1 from neon_auth."user" where id::text = request.provider_id) then return false; end if;

  select coalesce(array_agg((entry->>'id')::uuid), '{}'::uuid[])
    into owned_ids from jsonb_array_elements(request.businesses) entry;
  perform 1 from public.businesses where id = any(owned_ids) order by id for update;
  if exists (
    select 1 from public.businesses
    where (id = any(owned_ids)) is distinct from (owner_user_id = request.profile_id)
  ) then
    raise exception 'ACCOUNT_DELETION_OWNERSHIP_CHANGED';
  end if;

  -- Remove restrictive dependents before the business and profile cascades.
  delete from public.draft_expenses where business_id = any(owned_ids);
  delete from public.project_costing_material_lines where business_id = any(owned_ids);
  delete from public.material_purchase_lots where business_id = any(owned_ids);
  delete from public.material_stock_purchases where business_id = any(owned_ids);
  delete from public.material_stock_balances where business_id = any(owned_ids);
  delete from public.projects where business_id = any(owned_ids);
  delete from public.businesses where owner_user_id = request.profile_id;
  delete from public.profiles where id = request.profile_id;
  delete from ledger_private.account_deletions where id = request_id;
  return true;
end
$$;

revoke all on function ledger_private.owned_businesses_for_deletion() from public;
revoke all on function ledger_private.prepare_account_deletion(jsonb, text) from public;
revoke all on function ledger_private.guard_pending_business_owner() from public;
revoke all on function ledger_private.finish_account_deletion(uuid) from public;
grant execute on function ledger_private.owned_businesses_for_deletion() to ledger_runtime;
grant execute on function ledger_private.prepare_account_deletion(jsonb, text) to ledger_runtime;
grant execute on function ledger_private.finish_account_deletion(uuid) to ledger_runtime;
