import "server-only";
import type { MaterialNeedStatus } from "@/domain/atelier-production";
import type { MaterialUnit } from "@/domain/project-costing";
import type { createClient } from "@/lib/neon/server";

type MaterialItemRow = {
  category: string | null;
  color: string | null;
  id: string;
  name: string;
  notes: string | null;
  primary_unit: MaterialUnit;
  sku_code: string | null;
  width_cm: number | null;
};

type StockBalanceRow = {
  available_quantity: number;
  average_unit_cost: number;
  id: string;
  material_item_id: string;
  material_items: {
    color: string | null;
    name: string;
    primary_unit: MaterialUnit;
    sku_code: string | null;
    width_cm: number | null;
  } | null;
  total_value: number;
  unit: MaterialUnit;
};

type StockPurchaseRow = {
  id: string;
  material_items: {
    color: string | null;
    name: string;
    sku_code: string | null;
    width_cm: number | null;
  } | null;
  purchased_at: string;
  purchased_quantity: number;
  supplier_name: string | null;
  total_cost: number;
  unit: MaterialUnit;
  unit_cost: number;
};

type ProjectOption = { id: string; name: string };
type MaterialNeedRow = {
  id: string;
  name: string;
  notes: string | null;
  project_id: string;
  projects: { name: string } | null;
  quantity: number | null;
  status: MaterialNeedStatus;
  target_date: string | null;
  unit: string | null;
  updated_at: string;
};

export type MaterialsSnapshot = { items: MaterialItemRow[]; balances: StockBalanceRow[]; purchases: StockPurchaseRow[]; projects: ProjectOption[]; materialNeeds: MaterialNeedRow[]; totalStockValue: number; totalAvailableSkus: number };

export async function readMaterials(businessId: string, ledger: Awaited<ReturnType<typeof createClient>>): Promise<MaterialsSnapshot> {
  const [
    { data: materialItems, error: materialItemsError },
    { data: stockBalances, error: stockBalancesError },
    { data: stockPurchases, error: stockPurchasesError },
    { data: projects, error: projectsError },
    { data: materialNeeds, error: materialNeedsError },
  ] = await Promise.all([
    ledger
      .from("material_items")
      .select("id, name, category, color, sku_code, width_cm, primary_unit, notes")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .returns<MaterialItemRow[]>(),
    ledger
      .from("material_stock_balances")
      .select(
        "id, material_item_id, unit, available_quantity, average_unit_cost, total_value, material_items!material_stock_balances_material_item_id_fkey(name, color, sku_code, width_cm, primary_unit)",
      )
      .eq("business_id", businessId)
      .order("updated_at", { ascending: false })
      .returns<StockBalanceRow[]>(),
    ledger
      .from("material_stock_purchases")
      .select(
        "id, supplier_name, unit, purchased_quantity, total_cost, unit_cost, purchased_at, material_items!material_stock_purchases_material_item_id_fkey(name, color, sku_code, width_cm)",
      )
      .eq("business_id", businessId)
      .order("purchased_at", { ascending: false })
      .limit(8)
      .returns<StockPurchaseRow[]>(),
    ledger.from("projects").select("id, name").eq("business_id", businessId).order("name", { ascending: true }).returns<ProjectOption[]>(),
    ledger.from("project_material_needs").select("id, project_id, name, quantity, unit, status, target_date, notes, updated_at, projects(name)")
      .eq("business_id", businessId).order("target_date", { ascending: true }).returns<MaterialNeedRow[]>(),
  ]);

  const firstError = materialItemsError ?? stockBalancesError ?? stockPurchasesError ?? projectsError ?? materialNeedsError;

  if (firstError) {
    throw new Error(firstError.message);
  }

  const items = materialItems ?? [];
  const balances = stockBalances ?? [];
  const purchases = stockPurchases ?? [];
  const totalStockValue = balances.reduce(
    (total, balance) => total + Number(balance.total_value),
    0,
  );
  const totalAvailableSkus = balances.filter(
    (balance) => Number(balance.available_quantity) > 0,
  ).length;

  return { items, balances, purchases, projects: projects ?? [], materialNeeds: materialNeeds ?? [], totalStockValue, totalAvailableSkus };
}
