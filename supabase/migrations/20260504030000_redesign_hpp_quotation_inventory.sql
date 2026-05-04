create type public.costing_line_status as enum ('draft', 'saved');

alter table public.material_items
add column primary_unit public.material_unit;

update public.material_items mi
set primary_unit = coalesce(
  (
    select mpl.unit
    from public.material_purchase_lots mpl
    where mpl.material_item_id = mi.id
    order by mpl.created_at desc
    limit 1
  ),
  'meter'::public.material_unit
);

alter table public.material_items
alter column primary_unit set not null;

alter table public.material_items
add constraint material_items_business_id_id_key unique (business_id, id);

create table public.material_stock_balances (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  material_item_id uuid not null references public.material_items(id) on delete restrict,
  unit public.material_unit not null,
  available_quantity numeric(14, 3) not null default 0 check (available_quantity >= 0),
  average_unit_cost numeric(14, 4) not null default 0 check (average_unit_cost >= 0),
  total_value numeric(14, 0) generated always as (
    round(available_quantity * average_unit_cost, 0)
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, material_item_id),
  foreign key (business_id, material_item_id)
    references public.material_items(business_id, id)
    on delete restrict
);

create table public.material_stock_purchases (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  material_item_id uuid not null references public.material_items(id) on delete restrict,
  supplier_name text,
  unit public.material_unit not null,
  purchased_quantity numeric(14, 3) not null check (purchased_quantity > 0),
  total_cost numeric(14, 0) not null check (total_cost >= 0),
  unit_cost numeric(14, 4) generated always as (
    case
      when purchased_quantity = 0 then 0
      else total_cost / purchased_quantity
    end
  ) stored,
  purchased_at date not null default current_date,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (business_id, material_item_id)
    references public.material_items(business_id, id)
    on delete restrict
);

create index material_stock_balances_business_id_idx
on public.material_stock_balances(business_id);

create index material_stock_balances_item_id_idx
on public.material_stock_balances(material_item_id);

create index material_stock_purchases_business_id_idx
on public.material_stock_purchases(business_id);

create index material_stock_purchases_item_id_idx
on public.material_stock_purchases(material_item_id);

create trigger set_material_stock_balances_updated_at
before update on public.material_stock_balances
for each row execute function public.set_updated_at();

alter table public.material_stock_balances enable row level security;
alter table public.material_stock_purchases enable row level security;

create policy "Members can read stock balances"
on public.material_stock_balances for select
to authenticated
using (public.is_business_member(business_id));

create policy "Owners can create stock balances"
on public.material_stock_balances for insert
to authenticated
with check (public.is_business_owner(business_id));

create policy "Owners can update stock balances"
on public.material_stock_balances for update
to authenticated
using (public.is_business_owner(business_id))
with check (public.is_business_owner(business_id));

create policy "Members can read stock purchases"
on public.material_stock_purchases for select
to authenticated
using (public.is_business_member(business_id));

create policy "Owners can create stock purchases"
on public.material_stock_purchases for insert
to authenticated
with check (
  public.is_business_owner(business_id)
  and exists (
    select 1
    from public.material_items mi
    where mi.id = material_item_id
      and mi.business_id = material_stock_purchases.business_id
      and mi.primary_unit = material_stock_purchases.unit
  )
);

insert into public.material_stock_balances (
  business_id,
  material_item_id,
  unit,
  available_quantity,
  average_unit_cost
)
select
  mpl.business_id,
  mpl.material_item_id,
  mi.primary_unit,
  sum(mpl.remaining_quantity),
  case
    when sum(mpl.remaining_quantity) = 0 then 0
    else sum(mpl.remaining_quantity * mpl.unit_cost) / sum(mpl.remaining_quantity)
  end
from public.material_purchase_lots mpl
join public.material_items mi on mi.id = mpl.material_item_id
where mpl.unit = mi.primary_unit
group by mpl.business_id, mpl.material_item_id, mi.primary_unit
on conflict (business_id, material_item_id) do nothing;

alter table public.project_costings
add column archived_at timestamptz;

with ranked_costings as (
  select
    id,
    row_number() over (
      partition by business_id, project_id
      order by created_at desc, id desc
    ) as active_rank
  from public.project_costings
  where archived_at is null
)
update public.project_costings pc
set archived_at = now(),
    updated_at = now()
from ranked_costings rc
where rc.id = pc.id
  and rc.active_rank > 1;

create unique index project_costings_one_active_per_project_idx
on public.project_costings(project_id)
where archived_at is null;

alter table public.project_costing_material_lines
alter column purchase_lot_id drop not null,
add column material_item_id uuid references public.material_items(id) on delete restrict,
add column status public.costing_line_status not null default 'draft',
add column saved_at timestamptz,
add column saved_by uuid references public.profiles(id) on delete set null;

update public.project_costing_material_lines ml
set material_item_id = mpl.material_item_id
from public.material_purchase_lots mpl
where ml.purchase_lot_id = mpl.id
  and ml.material_item_id is null;

alter table public.project_costing_material_lines
add constraint project_costing_material_lines_material_item_fk
foreign key (business_id, material_item_id)
references public.material_items(business_id, id)
on delete restrict;

alter table public.project_costing_material_lines
add constraint project_costing_material_lines_material_source_check
check (material_item_id is not null or purchase_lot_id is not null);

alter table public.project_costing_cost_lines
add column status public.costing_line_status not null default 'draft',
add column saved_at timestamptz,
add column saved_by uuid references public.profiles(id) on delete set null,
add column expense_id uuid references public.expenses(id) on delete set null;

drop policy if exists "Members can create material costing lines"
on public.project_costing_material_lines;

drop policy if exists "Members can delete material costing lines"
on public.project_costing_material_lines;

drop policy if exists "Members can create costing cost lines"
on public.project_costing_cost_lines;

drop policy if exists "Members can delete costing cost lines"
on public.project_costing_cost_lines;

create policy "Members can create draft material costing lines"
on public.project_costing_material_lines for insert
to authenticated
with check (
  public.is_business_member(business_id)
  and status = 'draft'
  and saved_at is null
  and saved_by is null
  and exists (
    select 1
    from public.project_costings pc
    where pc.id = costing_id
      and pc.business_id = project_costing_material_lines.business_id
      and pc.archived_at is null
  )
  and exists (
    select 1
    from public.material_items mi
    where mi.id = material_item_id
      and mi.business_id = project_costing_material_lines.business_id
      and mi.primary_unit = project_costing_material_lines.unit
  )
);

create policy "Members can update draft material costing lines"
on public.project_costing_material_lines for update
to authenticated
using (
  public.is_business_member(business_id)
  and status = 'draft'
)
with check (
  public.is_business_member(business_id)
  and status = 'draft'
  and saved_at is null
  and saved_by is null
);

create policy "Members can delete draft material costing lines"
on public.project_costing_material_lines for delete
to authenticated
using (
  public.is_business_member(business_id)
  and status = 'draft'
);

create policy "Members can create draft costing cost lines"
on public.project_costing_cost_lines for insert
to authenticated
with check (
  public.is_business_member(business_id)
  and status = 'draft'
  and saved_at is null
  and saved_by is null
  and expense_id is null
  and exists (
    select 1
    from public.project_costings pc
    where pc.id = costing_id
      and pc.business_id = project_costing_cost_lines.business_id
      and pc.archived_at is null
  )
);

create policy "Members can update draft costing cost lines"
on public.project_costing_cost_lines for update
to authenticated
using (
  public.is_business_member(business_id)
  and status = 'draft'
)
with check (
  public.is_business_member(business_id)
  and status = 'draft'
  and saved_at is null
  and saved_by is null
  and expense_id is null
);

create policy "Members can delete draft costing cost lines"
on public.project_costing_cost_lines for delete
to authenticated
using (
  public.is_business_member(business_id)
  and status = 'draft'
);

create or replace function public.ensure_project_costing(target_project_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  project_record public.projects%rowtype;
  costing_id uuid;
begin
  select *
  into project_record
  from public.projects
  where id = target_project_id;

  if project_record.id is null then
    raise exception 'Proyek tidak ditemukan.';
  end if;

  if not public.is_business_member(project_record.business_id) then
    raise exception 'Akses proyek ditolak.';
  end if;

  select id
  into costing_id
  from public.project_costings
  where project_id = target_project_id
    and archived_at is null
  order by created_at desc
  limit 1;

  if costing_id is not null then
    return costing_id;
  end if;

  insert into public.project_costings (
    business_id,
    project_id,
    status,
    title
  )
  values (
    project_record.business_id,
    project_record.id,
    'draft',
    concat('Quotation ', project_record.name)
  )
  returning id into costing_id;

  return costing_id;
end;
$$;

create or replace function public.record_material_stock_purchase(
  target_material_item_id uuid,
  target_purchased_quantity numeric,
  target_total_cost numeric,
  target_supplier_name text default null,
  target_purchased_at date default current_date,
  target_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  material_record public.material_items%rowtype;
  balance_record public.material_stock_balances%rowtype;
  created_purchase_id uuid;
  next_quantity numeric(14, 3);
  next_average numeric(14, 4);
begin
  select *
  into material_record
  from public.material_items
  where id = target_material_item_id
  for update;

  if material_record.id is null then
    raise exception 'SKU bahan tidak ditemukan.';
  end if;

  if not public.is_business_owner(material_record.business_id) then
    raise exception 'Hanya owner yang bisa mencatat pembelian stock.';
  end if;

  if target_purchased_quantity <= 0 then
    raise exception 'Qty pembelian harus lebih dari nol.';
  end if;

  if target_total_cost < 0 then
    raise exception 'Total pembelian tidak boleh negatif.';
  end if;

  insert into public.material_stock_purchases (
    business_id,
    material_item_id,
    supplier_name,
    unit,
    purchased_quantity,
    total_cost,
    purchased_at,
    notes,
    created_by
  )
  values (
    material_record.business_id,
    material_record.id,
    nullif(target_supplier_name, ''),
    material_record.primary_unit,
    target_purchased_quantity,
    target_total_cost,
    target_purchased_at,
    nullif(target_notes, ''),
    auth.uid()
  )
  returning id into created_purchase_id;

  insert into public.material_stock_balances (
    business_id,
    material_item_id,
    unit,
    available_quantity,
    average_unit_cost
  )
  values (
    material_record.business_id,
    material_record.id,
    material_record.primary_unit,
    0,
    0
  )
  on conflict (business_id, material_item_id) do nothing;

  select *
  into balance_record
  from public.material_stock_balances
  where business_id = material_record.business_id
    and material_item_id = material_record.id
  for update;

  next_quantity = balance_record.available_quantity + target_purchased_quantity;
  next_average = case
    when next_quantity = 0 then 0
    else (
      balance_record.available_quantity * balance_record.average_unit_cost
      + target_total_cost
    ) / next_quantity
  end;

  update public.material_stock_balances
  set available_quantity = next_quantity,
      average_unit_cost = next_average,
      updated_at = now()
  where id = balance_record.id;

  return created_purchase_id;
end;
$$;

create or replace function public.save_project_material_line(target_line_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  line_record public.project_costing_material_lines%rowtype;
  balance_record public.material_stock_balances%rowtype;
begin
  select *
  into line_record
  from public.project_costing_material_lines
  where id = target_line_id
  for update;

  if line_record.id is null then
    raise exception 'Line bahan tidak ditemukan.';
  end if;

  if not public.is_business_owner(line_record.business_id) then
    raise exception 'Hanya owner yang bisa mencatat pemakaian bahan.';
  end if;

  if line_record.material_item_id is null then
    raise exception 'Line bahan lama belum terhubung ke SKU.';
  end if;

  select *
  into balance_record
  from public.material_stock_balances
  where business_id = line_record.business_id
    and material_item_id = line_record.material_item_id
  for update;

  if balance_record.id is null then
    raise exception 'Stock SKU belum tersedia.';
  end if;

  if balance_record.unit <> line_record.unit then
    raise exception 'Unit line tidak sama dengan unit utama SKU.';
  end if;

  if line_record.status = 'saved' then
    update public.material_stock_balances
    set available_quantity = available_quantity + line_record.used_quantity,
        updated_at = now()
    where id = balance_record.id
    returning * into balance_record;
  end if;

  if balance_record.available_quantity < line_record.used_quantity then
    raise exception 'Stock SKU tidak cukup untuk dicatat.';
  end if;

  update public.material_stock_balances
  set available_quantity = available_quantity - line_record.used_quantity,
      updated_at = now()
  where id = balance_record.id;

  update public.project_costing_material_lines
  set status = 'saved',
      saved_at = now(),
      saved_by = auth.uid(),
      unit_cost_snapshot = balance_record.average_unit_cost,
      purchase_lot_id = null
  where id = line_record.id;
end;
$$;

create or replace function public.save_project_cost_line(target_line_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  line_record public.project_costing_cost_lines%rowtype;
  costing_record public.project_costings%rowtype;
  created_expense_id uuid;
begin
  select *
  into line_record
  from public.project_costing_cost_lines
  where id = target_line_id
  for update;

  if line_record.id is null then
    raise exception 'Line biaya tidak ditemukan.';
  end if;

  if not public.is_business_owner(line_record.business_id) then
    raise exception 'Hanya owner yang bisa mencatat biaya proyek.';
  end if;

  select *
  into costing_record
  from public.project_costings
  where id = line_record.costing_id;

  if costing_record.id is null then
    raise exception 'Quotation tidak ditemukan.';
  end if;

  if line_record.expense_id is null then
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
      line_record.business_id,
      costing_record.project_id,
      line_record.category,
      line_record.amount,
      line_record.paid_to,
      current_date,
      concat_ws(' ', 'Biaya dari quotation:', line_record.label, nullif(line_record.notes, ''))
    )
    returning id into created_expense_id;
  else
    update public.expenses
    set category = line_record.category,
        amount = line_record.amount,
        paid_to = line_record.paid_to,
        notes = concat_ws(' ', 'Biaya dari quotation:', line_record.label, nullif(line_record.notes, ''))
    where id = line_record.expense_id
      and business_id = line_record.business_id
    returning id into created_expense_id;
  end if;

  update public.project_costing_cost_lines
  set status = 'saved',
      saved_at = now(),
      saved_by = auth.uid(),
      expense_id = created_expense_id
  where id = line_record.id;

  return created_expense_id;
end;
$$;

create or replace function public.delete_project_material_line(target_line_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  line_record public.project_costing_material_lines%rowtype;
begin
  select *
  into line_record
  from public.project_costing_material_lines
  where id = target_line_id
  for update;

  if line_record.id is null then
    return;
  end if;

  if line_record.status = 'saved' then
    if not public.is_business_owner(line_record.business_id) then
      raise exception 'Hanya owner yang bisa menghapus line bahan tercatat.';
    end if;

    update public.material_stock_balances
    set available_quantity = available_quantity + line_record.used_quantity,
        updated_at = now()
    where business_id = line_record.business_id
      and material_item_id = line_record.material_item_id;
  elsif not public.is_business_member(line_record.business_id) then
    raise exception 'Akses line bahan ditolak.';
  end if;

  delete from public.project_costing_material_lines
  where id = line_record.id;
end;
$$;

create or replace function public.delete_project_cost_line(target_line_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  line_record public.project_costing_cost_lines%rowtype;
begin
  select *
  into line_record
  from public.project_costing_cost_lines
  where id = target_line_id
  for update;

  if line_record.id is null then
    return;
  end if;

  if line_record.status = 'saved' then
    if not public.is_business_owner(line_record.business_id) then
      raise exception 'Hanya owner yang bisa menghapus line biaya tercatat.';
    end if;

    if line_record.expense_id is not null then
      delete from public.expenses
      where id = line_record.expense_id
        and business_id = line_record.business_id;
    end if;
  elsif not public.is_business_member(line_record.business_id) then
    raise exception 'Akses line biaya ditolak.';
  end if;

  delete from public.project_costing_cost_lines
  where id = line_record.id;
end;
$$;
