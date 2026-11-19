alter table public.project_costing_material_lines
add column if not exists manual_material_name text;

alter table public.project_costing_material_lines
drop constraint if exists project_costing_material_lines_material_source_check;

alter table public.project_costing_material_lines
add constraint project_costing_material_lines_material_source_check
check (
  material_item_id is not null
  or purchase_lot_id is not null
  or nullif(btrim(manual_material_name), '') is not null
);

drop policy if exists "Members can create draft material costing lines"
on public.project_costing_material_lines;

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
  and (
    exists (
      select 1
      from public.material_items mi
      where mi.id = material_item_id
        and mi.business_id = project_costing_material_lines.business_id
        and mi.primary_unit = project_costing_material_lines.unit
    )
    or (
      material_item_id is null
      and purchase_lot_id is null
      and nullif(btrim(manual_material_name), '') is not null
    )
  )
);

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
    update public.project_costing_material_lines
    set status = 'saved',
        saved_at = now(),
        saved_by = auth.uid(),
        purchase_lot_id = null
    where id = line_record.id;

    return;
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

    if line_record.material_item_id is not null then
      update public.material_stock_balances
      set available_quantity = available_quantity + line_record.used_quantity,
          updated_at = now()
      where business_id = line_record.business_id
        and material_item_id = line_record.material_item_id;
    end if;
  elsif not public.is_business_member(line_record.business_id) then
    raise exception 'Akses line bahan ditolak.';
  end if;

  delete from public.project_costing_material_lines
  where id = line_record.id;
end;
$$;
