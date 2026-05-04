create type public.material_unit as enum ('meter', 'gram', 'piece');

create type public.project_costing_status as enum ('draft', 'approved');

create type public.draft_expense_status as enum ('draft', 'posted');

create table public.material_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  category text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.material_purchase_lots (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  material_item_id uuid not null references public.material_items(id) on delete restrict,
  supplier_name text,
  supplier_item_code text,
  color text,
  unit public.material_unit not null,
  purchased_quantity numeric(14, 3) not null check (purchased_quantity > 0),
  remaining_quantity numeric(14, 3) not null check (remaining_quantity >= 0),
  total_cost numeric(14, 0) not null check (total_cost >= 0),
  unit_cost numeric(14, 4) generated always as (
    case
      when purchased_quantity = 0 then 0
      else total_cost / purchased_quantity
    end
  ) stored,
  purchased_at date not null default current_date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_costings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  status public.project_costing_status not null default 'draft',
  title text not null,
  rent_multiplier numeric(8, 2) not null default 3 check (rent_multiplier >= 0),
  sell_multiplier numeric(8, 2) not null default 4 check (sell_multiplier >= 0),
  target_margin_percent numeric(5, 2) not null default 50 check (
    target_margin_percent >= 0
    and target_margin_percent < 100
  ),
  manual_rent_price numeric(14, 0) check (manual_rent_price is null or manual_rent_price >= 0),
  manual_sell_price numeric(14, 0) check (manual_sell_price is null or manual_sell_price >= 0),
  approved_at timestamptz,
  approved_by uuid references public.profiles(id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_costing_material_lines (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  costing_id uuid not null references public.project_costings(id) on delete cascade,
  purchase_lot_id uuid not null references public.material_purchase_lots(id) on delete restrict,
  description text,
  used_quantity numeric(14, 3) not null check (used_quantity > 0),
  unit public.material_unit not null,
  unit_cost_snapshot numeric(14, 4) not null check (unit_cost_snapshot >= 0),
  line_cost numeric(14, 0) generated always as (
    round(used_quantity * unit_cost_snapshot, 0)
  ) stored,
  created_at timestamptz not null default now()
);

create table public.project_costing_cost_lines (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  costing_id uuid not null references public.project_costings(id) on delete cascade,
  label text not null,
  category public.expense_category not null default 'other',
  amount numeric(14, 0) not null check (amount >= 0),
  paid_to text,
  notes text,
  created_at timestamptz not null default now()
);

create table public.draft_expenses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  costing_id uuid not null references public.project_costings(id) on delete cascade,
  material_line_id uuid references public.project_costing_material_lines(id) on delete set null,
  cost_line_id uuid references public.project_costing_cost_lines(id) on delete set null,
  category public.expense_category not null default 'other',
  amount numeric(14, 0) not null check (amount >= 0),
  paid_to text,
  notes text,
  status public.draft_expense_status not null default 'draft',
  posted_expense_id uuid references public.expenses(id) on delete set null,
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  check (
    (material_line_id is not null and cost_line_id is null)
    or (material_line_id is null and cost_line_id is not null)
  )
);

create index material_items_business_id_idx on public.material_items(business_id);
create index material_purchase_lots_business_id_idx on public.material_purchase_lots(business_id);
create index material_purchase_lots_item_id_idx on public.material_purchase_lots(material_item_id);
create index project_costings_business_id_idx on public.project_costings(business_id);
create index project_costings_project_id_idx on public.project_costings(project_id);
create index project_costing_material_lines_business_id_idx on public.project_costing_material_lines(business_id);
create index project_costing_material_lines_costing_id_idx on public.project_costing_material_lines(costing_id);
create index project_costing_cost_lines_business_id_idx on public.project_costing_cost_lines(business_id);
create index project_costing_cost_lines_costing_id_idx on public.project_costing_cost_lines(costing_id);
create index draft_expenses_business_id_idx on public.draft_expenses(business_id);
create index draft_expenses_project_id_idx on public.draft_expenses(project_id);
create index draft_expenses_costing_id_idx on public.draft_expenses(costing_id);

create trigger set_material_items_updated_at
before update on public.material_items
for each row execute function public.set_updated_at();

create trigger set_material_purchase_lots_updated_at
before update on public.material_purchase_lots
for each row execute function public.set_updated_at();

create trigger set_project_costings_updated_at
before update on public.project_costings
for each row execute function public.set_updated_at();

alter table public.material_items enable row level security;
alter table public.material_purchase_lots enable row level security;
alter table public.project_costings enable row level security;
alter table public.project_costing_material_lines enable row level security;
alter table public.project_costing_cost_lines enable row level security;
alter table public.draft_expenses enable row level security;

create policy "Members can read material items"
on public.material_items for select
to authenticated
using (public.is_business_member(business_id));

create policy "Members can create material items"
on public.material_items for insert
to authenticated
with check (public.is_business_member(business_id));

create policy "Members can update material items"
on public.material_items for update
to authenticated
using (public.is_business_member(business_id))
with check (public.is_business_member(business_id));

create policy "Owners can delete material items"
on public.material_items for delete
to authenticated
using (public.is_business_owner(business_id));

create policy "Members can read purchase lots"
on public.material_purchase_lots for select
to authenticated
using (public.is_business_member(business_id));

create policy "Members can create purchase lots"
on public.material_purchase_lots for insert
to authenticated
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.material_items mi
    where mi.id = material_item_id
      and mi.business_id = material_purchase_lots.business_id
  )
);

create policy "Members can update purchase lots"
on public.material_purchase_lots for update
to authenticated
using (public.is_business_member(business_id))
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.material_items mi
    where mi.id = material_item_id
      and mi.business_id = material_purchase_lots.business_id
  )
);

create policy "Owners can delete purchase lots"
on public.material_purchase_lots for delete
to authenticated
using (public.is_business_owner(business_id));

create policy "Members can read project costings"
on public.project_costings for select
to authenticated
using (public.is_business_member(business_id));

create policy "Members can create project costings"
on public.project_costings for insert
to authenticated
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.projects p
    where p.id = project_id
      and p.business_id = project_costings.business_id
  )
);

create policy "Members can update draft project costings"
on public.project_costings for update
to authenticated
using (
  public.is_business_member(business_id)
  and status = 'draft'
)
with check (
  public.is_business_member(business_id)
  and status = 'draft'
  and exists (
    select 1
    from public.projects p
    where p.id = project_id
      and p.business_id = project_costings.business_id
  )
);

create policy "Owners can delete draft project costings"
on public.project_costings for delete
to authenticated
using (
  public.is_business_owner(business_id)
  and status = 'draft'
);

create policy "Members can read material costing lines"
on public.project_costing_material_lines for select
to authenticated
using (public.is_business_member(business_id));

create policy "Members can create material costing lines"
on public.project_costing_material_lines for insert
to authenticated
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.project_costings pc
    where pc.id = costing_id
      and pc.business_id = project_costing_material_lines.business_id
      and pc.status = 'draft'
  )
  and exists (
    select 1
    from public.material_purchase_lots mpl
    where mpl.id = purchase_lot_id
      and mpl.business_id = project_costing_material_lines.business_id
      and mpl.unit = project_costing_material_lines.unit
  )
);

create policy "Members can delete material costing lines"
on public.project_costing_material_lines for delete
to authenticated
using (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.project_costings pc
    where pc.id = costing_id
      and pc.business_id = project_costing_material_lines.business_id
      and pc.status = 'draft'
  )
);

create policy "Members can read costing cost lines"
on public.project_costing_cost_lines for select
to authenticated
using (public.is_business_member(business_id));

create policy "Members can create costing cost lines"
on public.project_costing_cost_lines for insert
to authenticated
with check (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.project_costings pc
    where pc.id = costing_id
      and pc.business_id = project_costing_cost_lines.business_id
      and pc.status = 'draft'
  )
);

create policy "Members can delete costing cost lines"
on public.project_costing_cost_lines for delete
to authenticated
using (
  public.is_business_member(business_id)
  and exists (
    select 1
    from public.project_costings pc
    where pc.id = costing_id
      and pc.business_id = project_costing_cost_lines.business_id
      and pc.status = 'draft'
  )
);

create policy "Members can read draft expenses"
on public.draft_expenses for select
to authenticated
using (public.is_business_member(business_id));

create policy "Owners can update draft expenses"
on public.draft_expenses for update
to authenticated
using (public.is_business_owner(business_id))
with check (public.is_business_owner(business_id));

create or replace function public.approve_project_costing(target_costing_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  costing_record public.project_costings%rowtype;
  material_record record;
begin
  select *
  into costing_record
  from public.project_costings
  where id = target_costing_id
  for update;

  if costing_record.id is null then
    raise exception 'Costing tidak ditemukan.';
  end if;

  if not public.is_business_owner(costing_record.business_id) then
    raise exception 'Hanya owner yang bisa approve costing.';
  end if;

  if costing_record.status <> 'draft' then
    raise exception 'Costing sudah bukan draft.';
  end if;

  for material_record in
    select
      ml.id,
      ml.used_quantity,
      mpl.remaining_quantity
    from public.project_costing_material_lines ml
    join public.material_purchase_lots mpl on mpl.id = ml.purchase_lot_id
    where ml.costing_id = target_costing_id
    for update of mpl
  loop
    if material_record.remaining_quantity < material_record.used_quantity then
      raise exception 'Sisa stok tidak cukup untuk salah satu bahan.';
    end if;
  end loop;

  update public.material_purchase_lots mpl
  set remaining_quantity = mpl.remaining_quantity - ml.used_quantity,
      updated_at = now()
  from public.project_costing_material_lines ml
  where ml.costing_id = target_costing_id
    and ml.purchase_lot_id = mpl.id;

  update public.project_costings
  set status = 'approved',
      approved_at = now(),
      approved_by = auth.uid(),
      updated_at = now()
  where id = target_costing_id;

  insert into public.draft_expenses (
    business_id,
    project_id,
    costing_id,
    material_line_id,
    category,
    amount,
    paid_to,
    notes
  )
  select
    costing_record.business_id,
    costing_record.project_id,
    costing_record.id,
    ml.id,
    'materials',
    ml.line_cost,
    mpl.supplier_name,
    concat_ws(
      ' ',
      'Draft bahan dari costing:',
      mi.name,
      nullif(mpl.color, ''),
      concat(ml.used_quantity::text, ' ', ml.unit::text)
    )
  from public.project_costing_material_lines ml
  join public.material_purchase_lots mpl on mpl.id = ml.purchase_lot_id
  join public.material_items mi on mi.id = mpl.material_item_id
  where ml.costing_id = target_costing_id;

  insert into public.draft_expenses (
    business_id,
    project_id,
    costing_id,
    cost_line_id,
    category,
    amount,
    paid_to,
    notes
  )
  select
    costing_record.business_id,
    costing_record.project_id,
    costing_record.id,
    cl.id,
    cl.category,
    cl.amount,
    cl.paid_to,
    concat_ws(' ', 'Draft biaya dari costing:', cl.label, nullif(cl.notes, ''))
  from public.project_costing_cost_lines cl
  where cl.costing_id = target_costing_id;
end;
$$;

create or replace function public.post_draft_expense(
  target_draft_expense_id uuid,
  target_spent_at date default current_date
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  draft_record public.draft_expenses%rowtype;
  created_expense_id uuid;
begin
  select *
  into draft_record
  from public.draft_expenses
  where id = target_draft_expense_id
  for update;

  if draft_record.id is null then
    raise exception 'Draft expense tidak ditemukan.';
  end if;

  if not public.is_business_owner(draft_record.business_id) then
    raise exception 'Hanya owner yang bisa posting draft expense.';
  end if;

  if draft_record.status <> 'draft' then
    raise exception 'Draft expense sudah diposting.';
  end if;

  insert into public.expenses (
    business_id,
    project_id,
    category,
    amount,
    paid_to,
    spent_at,
    notes
  )
  values (
    draft_record.business_id,
    draft_record.project_id,
    draft_record.category,
    draft_record.amount,
    draft_record.paid_to,
    target_spent_at,
    draft_record.notes
  )
  returning id into created_expense_id;

  update public.draft_expenses
  set status = 'posted',
      posted_expense_id = created_expense_id,
      posted_at = now()
  where id = draft_record.id;

  return created_expense_id;
end;
$$;
