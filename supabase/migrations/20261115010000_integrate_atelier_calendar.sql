alter table public.clients
  add column source_site_client_id text;

create unique index clients_source_site_id_idx
  on public.clients (business_id, source_site_client_id)
  where source_site_client_id is not null;

alter table public.projects
  alter column client_id drop not null,
  add column financial_tracking_enabled boolean not null default true,
  add column atelier_type text,
  add column atelier_group text,
  add column atelier_stage text,
  add column atelier_owner text,
  add column atelier_workflow text,
  add column atelier_status text,
  add column source_site_project_id text;

alter table public.projects
  add constraint projects_atelier_status_check check (
    atelier_status is null or atelier_status in (
      'Planning', 'Sampling', 'In Progress', 'Hand Over',
      'Need Checking', 'Waiting for Client', 'Delayed', 'Done'
    )
  );

create unique index projects_source_site_id_idx
  on public.projects (business_id, source_site_project_id)
  where source_site_project_id is not null;

create unique index projects_business_id_id_key
  on public.projects (business_id, id);

create policy "Members can create operational projects"
on public.projects for insert to authenticated
with check (
  public.is_business_member(business_id)
  and financial_tracking_enabled = false
  and client_id is null
);

create policy "Members can update operational projects"
on public.projects for update to authenticated
using (public.is_business_member(business_id))
with check (
  public.is_business_member(business_id)
  and financial_tracking_enabled = false
  and client_id is null
);

alter table public.project_tasks
  add column work_category text,
  add column work_subline text,
  add column assigned_role text,
  add column start_date date,
  add column scheduled_dates date[] not null default '{}',
  add column atelier_status text,
  add column source_site_work_id text,
  add column is_tentative boolean not null default false;

create unique index project_tasks_source_site_work_id_idx
  on public.project_tasks (business_id, source_site_work_id)
  where source_site_work_id is not null;

alter table public.project_timeline_entries
  add column title text,
  add column assigned_role text,
  add column scheduled_time time,
  add column timezone text not null default 'Asia/Jakarta',
  add column is_tentative boolean not null default false,
  add column source_site_event_id text;

create unique index project_timeline_entries_source_site_event_id_idx
  on public.project_timeline_entries (business_id, source_site_event_id)
  where source_site_event_id is not null;

create table public.project_decisions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  status text not null default 'needs_checking'
    check (status in ('tentative', 'needs_checking', 'approved', 'changes_requested', 'cancelled')),
  assigned_to text,
  reviewer_region text,
  target_date date,
  notes text,
  source_site_decision_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (business_id, project_id)
    references public.projects(business_id, id) on delete cascade
);

create unique index project_decisions_source_site_id_idx
  on public.project_decisions (business_id, source_site_decision_id)
  where source_site_decision_id is not null;
create index project_decisions_business_status_date_idx
  on public.project_decisions (business_id, status, target_date);
create index project_decisions_project_id_idx
  on public.project_decisions (project_id);

create table public.project_material_needs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  material_item_id uuid references public.material_items(id) on delete set null,
  name text not null,
  quantity numeric(14, 3) check (quantity is null or quantity > 0),
  unit text,
  status text not null default 'planned'
    check (status in ('planned', 'needs_checking', 'unavailable', 'ordered', 'ready', 'cancelled')),
  target_date date,
  notes text,
  source_site_material_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (business_id, project_id)
    references public.projects(business_id, id) on delete cascade
);

create unique index project_material_needs_source_site_id_idx
  on public.project_material_needs (business_id, source_site_material_id)
  where source_site_material_id is not null;
create index project_material_needs_business_status_date_idx
  on public.project_material_needs (business_id, status, target_date);
create index project_material_needs_project_id_idx
  on public.project_material_needs (project_id);

create table public.project_quality_checks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  status text not null default 'pending'
    check (status in ('pending', 'passed', 'failed', 'waived')),
  sort_order integer not null default 0,
  notes text,
  source_site_quality_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (business_id, project_id)
    references public.projects(business_id, id) on delete cascade
);

create unique index project_quality_checks_source_site_id_idx
  on public.project_quality_checks (business_id, source_site_quality_id)
  where source_site_quality_id is not null;
create index project_quality_checks_project_id_idx
  on public.project_quality_checks (project_id, sort_order);

create table public.monthly_planning_notes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  month date not null,
  focus text not null default '',
  notes text not null default '',
  source_site_month text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, month)
);

create unique index monthly_planning_notes_source_site_month_idx
  on public.monthly_planning_notes (business_id, source_site_month)
  where source_site_month is not null;

create index project_tasks_business_schedule_idx
  on public.project_tasks (business_id, due_date, start_date);
create index project_timeline_entries_business_schedule_idx
  on public.project_timeline_entries (business_id, scheduled_at, scheduled_time);

create trigger set_project_decisions_updated_at
before update on public.project_decisions
for each row execute function public.set_updated_at();

create trigger set_project_material_needs_updated_at
before update on public.project_material_needs
for each row execute function public.set_updated_at();

create trigger set_monthly_planning_notes_updated_at
before update on public.monthly_planning_notes
for each row execute function public.set_updated_at();

create trigger set_project_quality_checks_updated_at
before update on public.project_quality_checks
for each row execute function public.set_updated_at();

alter table public.project_decisions enable row level security;
alter table public.project_material_needs enable row level security;
alter table public.monthly_planning_notes enable row level security;
alter table public.project_quality_checks enable row level security;

create policy "Members can read project decisions"
on public.project_decisions for select to authenticated
using (public.is_business_member(business_id));
create policy "Members can manage project decisions"
on public.project_decisions for all to authenticated
using (public.is_business_member(business_id))
with check (
  public.is_business_member(business_id)
  and exists (
    select 1 from public.projects p
    where p.id = project_id and p.business_id = project_decisions.business_id
  )
);

create policy "Members can read project material needs"
on public.project_material_needs for select to authenticated
using (public.is_business_member(business_id));
create policy "Members can manage project material needs"
on public.project_material_needs for all to authenticated
using (public.is_business_member(business_id))
with check (
  public.is_business_member(business_id)
  and exists (
    select 1 from public.projects p
    where p.id = project_id and p.business_id = project_material_needs.business_id
  )
);

create policy "Members can read monthly planning notes"
on public.monthly_planning_notes for select to authenticated
using (public.is_business_member(business_id));
create policy "Members can manage monthly planning notes"
on public.monthly_planning_notes for all to authenticated
using (public.is_business_member(business_id))
with check (public.is_business_member(business_id));

create policy "Members can read project quality checks"
on public.project_quality_checks for select to authenticated
using (public.is_business_member(business_id));
create policy "Members can manage project quality checks"
on public.project_quality_checks for all to authenticated
using (public.is_business_member(business_id))
with check (
  public.is_business_member(business_id)
  and exists (
    select 1 from public.projects p
    where p.id = project_id and p.business_id = project_quality_checks.business_id
  )
);
