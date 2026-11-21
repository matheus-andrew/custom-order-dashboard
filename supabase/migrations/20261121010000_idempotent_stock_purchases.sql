-- Non-members have no role. Return false instead of NULL so PL/pgSQL owner
-- checks also reject them when called directly.
create or replace function public.is_business_owner(target_business_id uuid)
returns boolean language sql security definer stable set search_path = public
as $$ select coalesce(public.business_role(target_business_id) = 'owner', false); $$;

-- The request identifier and stock update commit together. Existing purchases
-- have no request identifier and retain their original values.
alter table public.material_stock_purchases
  add column request_id uuid;

create unique index material_stock_purchases_request_id_idx
  on public.material_stock_purchases (request_id)
  where request_id is not null;

create function public.record_material_stock_purchase_once(
  target_request_id uuid,
  target_material_item_id uuid,
  target_purchased_quantity numeric,
  target_total_cost numeric,
  target_supplier_name text,
  target_purchased_at date,
  target_notes text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  item_business_id uuid;
  existing public.material_stock_purchases%rowtype;
  purchase_id uuid;
begin
  if target_request_id is null then
    raise exception 'Permintaan pembelian tidak valid.';
  end if;

  select business_id into item_business_id
  from public.material_items where id = target_material_item_id;
  if item_business_id is null or public.is_business_owner(item_business_id) is not true then
    raise exception 'SKU tidak tersedia atau Anda tidak memiliki akses.';
  end if;

  -- A second attempt waits for the first transaction to commit or roll back.
  perform pg_advisory_xact_lock(hashtextextended(target_request_id::text, 0));
  select * into existing from public.material_stock_purchases
  where request_id = target_request_id;
  if existing.id is not null then
    if existing.business_id is distinct from item_business_id
      or existing.material_item_id is distinct from target_material_item_id
      or existing.purchased_quantity is distinct from target_purchased_quantity::numeric(14,3)
      or existing.total_cost is distinct from target_total_cost::numeric(14,0)
      or existing.supplier_name is distinct from nullif(target_supplier_name, '')
      or existing.purchased_at is distinct from target_purchased_at
      or existing.notes is distinct from nullif(target_notes, '') then
      raise exception 'Permintaan pembelian sudah digunakan untuk data berbeda.';
    end if;
    return existing.id;
  end if;

  purchase_id := public.record_material_stock_purchase(
    target_material_item_id, target_purchased_quantity, target_total_cost,
    target_supplier_name, target_purchased_at, target_notes
  );
  update public.material_stock_purchases set request_id = target_request_id
  where id = purchase_id;
  return purchase_id;
end;
$$;

revoke all on function public.record_material_stock_purchase_once(uuid, uuid, numeric, numeric, text, date, text) from public;
grant execute on function public.record_material_stock_purchase_once(uuid, uuid, numeric, numeric, text, date, text) to authenticated;
