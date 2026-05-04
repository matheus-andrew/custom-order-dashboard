alter table public.material_items
add column color text,
add column sku_code text,
add column width_cm numeric(8, 2) check (width_cm is null or width_cm > 0);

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
      nullif(mi.color, ''),
      case
        when mi.sku_code is null or mi.sku_code = '' then null
        else concat('code', mi.sku_code)
      end,
      case
        when mi.width_cm is null then null
        else concat(mi.width_cm::text, 'cm')
      end,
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
