create or replace function public.create_business_for_current_user(
  business_name text,
  selected_business_type public.business_type
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  new_business_id uuid;
  free_plan_id uuid;
begin
  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;

  insert into public.profiles (id, email)
  select au.id, coalesce(au.email, '')
  from auth.users au
  where au.id = current_user_id
  on conflict (id) do update
    set email = excluded.email;

  insert into public.businesses (
    owner_user_id,
    name,
    business_type,
    currency
  )
  values (
    current_user_id,
    business_name,
    selected_business_type,
    'IDR'
  )
  returning id into new_business_id;

  insert into public.business_members (
    business_id,
    user_id,
    role
  )
  values (
    new_business_id,
    current_user_id,
    'owner'
  );

  select id
  into free_plan_id
  from public.plans
  where slug = 'free';

  if free_plan_id is not null then
    insert into public.subscriptions (
      business_id,
      plan_id,
      status
    )
    values (
      new_business_id,
      free_plan_id,
      'active'
    );
  end if;

  return new_business_id;
end;
$$;

grant execute on function public.create_business_for_current_user(text, public.business_type)
to authenticated;
