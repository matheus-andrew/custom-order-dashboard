create or replace function public.list_business_members(
  target_business_id uuid
)
returns table (
  member_id uuid,
  user_id uuid,
  email text,
  display_name text,
  role public.member_role,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_business_owner(target_business_id) then
    raise exception 'Only owners can view business members';
  end if;

  return query
    select
      bm.id as member_id,
      bm.user_id,
      p.email,
      p.display_name,
      bm.role,
      bm.created_at
    from public.business_members bm
    join public.profiles p on p.id = bm.user_id
    where bm.business_id = target_business_id
    order by
      case when bm.role = 'owner' then 0 else 1 end,
      bm.created_at asc;
end;
$$;

create or replace function public.add_staff_member_by_email(
  target_business_id uuid,
  staff_email text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  clean_email text := lower(trim(staff_email));
  existing_member public.business_members%rowtype;
  new_member_id uuid;
  target_user_id uuid;
begin
  if clean_email = '' then
    raise exception 'Email staff wajib diisi';
  end if;

  if not public.is_business_owner(target_business_id) then
    raise exception 'Only owners can add staff';
  end if;

  select p.id
  into target_user_id
  from public.profiles p
  where lower(p.email) = clean_email
  limit 1;

  if target_user_id is null then
    raise exception 'Staff harus sign up terlebih dahulu';
  end if;

  select *
  into existing_member
  from public.business_members bm
  where bm.business_id = target_business_id
    and bm.user_id = target_user_id
  limit 1;

  if existing_member.id is not null then
    if existing_member.role = 'owner' then
      raise exception 'Owner sudah terdaftar di bisnis ini';
    end if;

    return existing_member.id;
  end if;

  insert into public.business_members (
    business_id,
    user_id,
    role
  )
  values (
    target_business_id,
    target_user_id,
    'staff'
  )
  returning id into new_member_id;

  return new_member_id;
end;
$$;

create or replace function public.remove_staff_member(
  target_business_id uuid,
  target_member_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_business_owner(target_business_id) then
    raise exception 'Only owners can remove staff';
  end if;

  delete from public.business_members bm
  where bm.id = target_member_id
    and bm.business_id = target_business_id
    and bm.role = 'staff';

  if not found then
    raise exception 'Staff member not found';
  end if;
end;
$$;

grant execute on function public.list_business_members(uuid)
to authenticated;

grant execute on function public.add_staff_member_by_email(uuid, text)
to authenticated;

grant execute on function public.remove_staff_member(uuid, uuid)
to authenticated;
