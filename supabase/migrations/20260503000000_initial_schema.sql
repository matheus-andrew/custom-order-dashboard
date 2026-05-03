create extension if not exists pgcrypto;

create type public.business_type as enum (
  'fashion_designer',
  'tailor',
  'atelier',
  'other_custom_order'
);

create type public.member_role as enum ('owner', 'staff');

create type public.project_status as enum (
  'inquiry',
  'quoted',
  'deposit_paid',
  'materials_bought',
  'in_production',
  'fitting_or_revision',
  'ready',
  'delivered',
  'completed',
  'cancelled'
);

create type public.payment_type as enum (
  'deposit',
  'progress',
  'final',
  'adjustment',
  'refund'
);

create type public.expense_category as enum (
  'materials',
  'worker',
  'vendor',
  'transport',
  'packaging',
  'revision',
  'other'
);

create type public.subscription_status as enum (
  'trialing',
  'active',
  'past_due',
  'cancelled'
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text,
  created_at timestamptz not null default now()
);

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.profiles(id) on delete restrict,
  name text not null,
  business_type public.business_type not null default 'fashion_designer',
  currency text not null default 'IDR',
  created_at timestamptz not null default now()
);

create table public.business_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.member_role not null,
  created_at timestamptz not null default now(),
  unique (business_id, user_id)
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  phone text,
  email text,
  notes text,
  created_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete restrict,
  name text not null,
  project_type text,
  status public.project_status not null default 'inquiry',
  quoted_amount numeric(14, 0) not null default 0 check (quoted_amount >= 0),
  estimated_cost_amount numeric(14, 0) not null default 0 check (estimated_cost_amount >= 0),
  deadline_date date,
  delivered_at timestamptz,
  completed_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  payment_type public.payment_type not null,
  amount numeric(14, 0) not null check (amount >= 0),
  payment_method text,
  paid_at date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  category public.expense_category not null default 'other',
  amount numeric(14, 0) not null check (amount >= 0),
  paid_to text,
  spent_at date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  active_project_limit integer,
  business_limit integer,
  staff_limit integer,
  includes_advanced_reports boolean not null default false,
  includes_export boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  plan_id uuid not null references public.plans(id) on delete restrict,
  status public.subscription_status not null default 'active',
  current_period_start date,
  current_period_end date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id)
);

create index business_members_user_id_idx on public.business_members(user_id);
create index business_members_business_id_idx on public.business_members(business_id);
create index clients_business_id_idx on public.clients(business_id);
create index projects_business_id_idx on public.projects(business_id);
create index projects_client_id_idx on public.projects(client_id);
create index payments_business_id_idx on public.payments(business_id);
create index payments_project_id_idx on public.payments(project_id);
create index expenses_business_id_idx on public.expenses(business_id);
create index expenses_project_id_idx on public.expenses(project_id);
create index subscriptions_business_id_idx on public.subscriptions(business_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_projects_updated_at
before update on public.projects
for each row execute function public.set_updated_at();

create trigger set_subscriptions_updated_at
before update on public.subscriptions
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(new.raw_user_meta_data ->> 'display_name', '')
  )
  on conflict (id) do update
    set email = excluded.email;

  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.is_business_member(target_business_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.business_members bm
    where bm.business_id = target_business_id
      and bm.user_id = auth.uid()
  );
$$;

create or replace function public.business_role(target_business_id uuid)
returns public.member_role
language sql
security definer
stable
set search_path = public
as $$
  select bm.role
  from public.business_members bm
  where bm.business_id = target_business_id
    and bm.user_id = auth.uid()
  limit 1;
$$;

create or replace function public.is_business_owner(target_business_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.business_role(target_business_id) = 'owner';
$$;

insert into public.plans (
  slug,
  name,
  active_project_limit,
  business_limit,
  staff_limit,
  includes_advanced_reports,
  includes_export
)
values
  ('free', 'Free', 10, 1, 0, false, false),
  ('premium', 'Premium', null, null, null, true, true)
on conflict (slug) do update set
  name = excluded.name,
  active_project_limit = excluded.active_project_limit,
  business_limit = excluded.business_limit,
  staff_limit = excluded.staff_limit,
  includes_advanced_reports = excluded.includes_advanced_reports,
  includes_export = excluded.includes_export;

alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.clients enable row level security;
alter table public.projects enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;

create policy "Users can read own profile"
on public.profiles for select
to authenticated
using (id = auth.uid());

create policy "Users can insert own profile"
on public.profiles for insert
to authenticated
with check (id = auth.uid());

create policy "Users can update own profile"
on public.profiles for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy "Members can read their businesses"
on public.businesses for select
to authenticated
using (public.is_business_member(id));

create policy "Users can create owned businesses"
on public.businesses for insert
to authenticated
with check (owner_user_id = auth.uid());

create policy "Owners can update businesses"
on public.businesses for update
to authenticated
using (public.is_business_owner(id))
with check (public.is_business_owner(id));

create policy "Members can read business members"
on public.business_members for select
to authenticated
using (public.is_business_member(business_id));

create policy "Owners can invite members"
on public.business_members for insert
to authenticated
with check (
  public.is_business_owner(business_id)
  or exists (
    select 1
    from public.businesses b
    where b.id = public.business_members.business_id
      and b.owner_user_id = auth.uid()
      and public.business_members.user_id = auth.uid()
      and public.business_members.role = 'owner'
  )
);

create policy "Owners can update members"
on public.business_members for update
to authenticated
using (public.is_business_owner(business_id))
with check (public.is_business_owner(business_id));

create policy "Owners can remove members"
on public.business_members for delete
to authenticated
using (public.is_business_owner(business_id));

create policy "Members can read clients"
on public.clients for select
to authenticated
using (public.is_business_member(business_id));

create policy "Members can create clients"
on public.clients for insert
to authenticated
with check (public.is_business_member(business_id));

create policy "Members can update clients"
on public.clients for update
to authenticated
using (public.is_business_member(business_id))
with check (public.is_business_member(business_id));

create policy "Owners can delete clients"
on public.clients for delete
to authenticated
using (public.is_business_owner(business_id));

create policy "Members can read projects"
on public.projects for select
to authenticated
using (public.is_business_member(business_id));

create policy "Members can create projects"
on public.projects for insert
to authenticated
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.clients c
    where c.id = client_id
      and c.business_id = projects.business_id
  )
);

create policy "Members can update projects"
on public.projects for update
to authenticated
using (public.is_business_member(business_id))
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.clients c
    where c.id = client_id
      and c.business_id = projects.business_id
  )
);

create policy "Owners can delete projects"
on public.projects for delete
to authenticated
using (public.is_business_owner(business_id));

create policy "Members can read payments"
on public.payments for select
to authenticated
using (public.is_business_member(business_id));

create policy "Members can create payments"
on public.payments for insert
to authenticated
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.projects p
    where p.id = project_id
      and p.business_id = payments.business_id
  )
);

create policy "Members can update payments"
on public.payments for update
to authenticated
using (public.is_business_member(business_id))
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.projects p
    where p.id = project_id
      and p.business_id = payments.business_id
  )
);

create policy "Owners can delete payments"
on public.payments for delete
to authenticated
using (public.is_business_owner(business_id));

create policy "Members can read expenses"
on public.expenses for select
to authenticated
using (public.is_business_member(business_id));

create policy "Members can create expenses"
on public.expenses for insert
to authenticated
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.projects p
    where p.id = project_id
      and p.business_id = expenses.business_id
  )
);

create policy "Members can update expenses"
on public.expenses for update
to authenticated
using (public.is_business_member(business_id))
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.projects p
    where p.id = project_id
      and p.business_id = expenses.business_id
  )
);

create policy "Owners can delete expenses"
on public.expenses for delete
to authenticated
using (public.is_business_owner(business_id));

create policy "Authenticated users can read plans"
on public.plans for select
to authenticated
using (true);

create policy "Owners can read subscriptions"
on public.subscriptions for select
to authenticated
using (public.is_business_owner(business_id));

create policy "Owners can create subscriptions"
on public.subscriptions for insert
to authenticated
with check (public.is_business_owner(business_id));

create policy "Owners can update subscriptions"
on public.subscriptions for update
to authenticated
using (public.is_business_owner(business_id))
with check (public.is_business_owner(business_id));
