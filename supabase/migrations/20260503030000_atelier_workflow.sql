create type public.timeline_entry_type as enum (
  'fitting',
  'revision',
  'approval',
  'delivery_prep',
  'pickup_delivery',
  'note'
);

create type public.timeline_entry_status as enum (
  'scheduled',
  'completed',
  'cancelled'
);

create type public.project_task_status as enum (
  'pending',
  'in_progress',
  'done',
  'skipped'
);

create table public.measurement_sets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  title text not null,
  measured_at date not null default current_date,
  measurements jsonb not null default '{}'::jsonb,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_timeline_entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  entry_type public.timeline_entry_type not null,
  status public.timeline_entry_status not null default 'scheduled',
  scheduled_at date,
  completed_at date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_tasks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  status public.project_task_status not null default 'pending',
  sort_order integer not null default 0,
  due_date date,
  completed_at date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index measurement_sets_business_id_idx on public.measurement_sets(business_id);
create index measurement_sets_client_id_idx on public.measurement_sets(client_id);
create index measurement_sets_project_id_idx on public.measurement_sets(project_id);
create index project_timeline_entries_business_id_idx on public.project_timeline_entries(business_id);
create index project_timeline_entries_project_id_idx on public.project_timeline_entries(project_id);
create index project_tasks_business_id_idx on public.project_tasks(business_id);
create index project_tasks_project_id_idx on public.project_tasks(project_id);

create trigger set_measurement_sets_updated_at
before update on public.measurement_sets
for each row execute function public.set_updated_at();

create trigger set_project_timeline_entries_updated_at
before update on public.project_timeline_entries
for each row execute function public.set_updated_at();

create trigger set_project_tasks_updated_at
before update on public.project_tasks
for each row execute function public.set_updated_at();

alter table public.measurement_sets enable row level security;
alter table public.project_timeline_entries enable row level security;
alter table public.project_tasks enable row level security;

create policy "Members can read measurement sets"
on public.measurement_sets for select
to authenticated
using (public.is_business_member(business_id));

create policy "Members can create measurement sets"
on public.measurement_sets for insert
to authenticated
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.clients c
    where c.id = client_id
      and c.business_id = measurement_sets.business_id
  )
  and (
    project_id is null
    or exists (
      select 1
      from public.projects p
      where p.id = project_id
        and p.business_id = measurement_sets.business_id
        and p.client_id = measurement_sets.client_id
    )
  )
);

create policy "Members can update measurement sets"
on public.measurement_sets for update
to authenticated
using (public.is_business_member(business_id))
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.clients c
    where c.id = client_id
      and c.business_id = measurement_sets.business_id
  )
  and (
    project_id is null
    or exists (
      select 1
      from public.projects p
      where p.id = project_id
        and p.business_id = measurement_sets.business_id
        and p.client_id = measurement_sets.client_id
    )
  )
);

create policy "Owners can delete measurement sets"
on public.measurement_sets for delete
to authenticated
using (public.is_business_owner(business_id));

create policy "Members can read timeline entries"
on public.project_timeline_entries for select
to authenticated
using (public.is_business_member(business_id));

create policy "Members can create timeline entries"
on public.project_timeline_entries for insert
to authenticated
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.projects p
    where p.id = project_id
      and p.business_id = project_timeline_entries.business_id
  )
);

create policy "Members can update timeline entries"
on public.project_timeline_entries for update
to authenticated
using (public.is_business_member(business_id))
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.projects p
    where p.id = project_id
      and p.business_id = project_timeline_entries.business_id
  )
);

create policy "Owners can delete timeline entries"
on public.project_timeline_entries for delete
to authenticated
using (public.is_business_owner(business_id));

create policy "Members can read project tasks"
on public.project_tasks for select
to authenticated
using (public.is_business_member(business_id));

create policy "Members can create project tasks"
on public.project_tasks for insert
to authenticated
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.projects p
    where p.id = project_id
      and p.business_id = project_tasks.business_id
  )
);

create policy "Members can update project tasks"
on public.project_tasks for update
to authenticated
using (public.is_business_member(business_id))
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.projects p
    where p.id = project_id
      and p.business_id = project_tasks.business_id
  )
);

create policy "Owners can delete project tasks"
on public.project_tasks for delete
to authenticated
using (public.is_business_owner(business_id));
