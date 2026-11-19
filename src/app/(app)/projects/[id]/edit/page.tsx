import { ActionForm } from "@/components/action-form";
import { notFound } from "next/navigation";
import {
  projectStatusLabels,
  projectStatuses,
  type ProjectStatus,
} from "@/domain/project-status";
import {
  ProjectQuotationEstimator,
  type QuotationDraftCostLine,
  type QuotationDraftMaterialLine,
  type QuotationMaterialOption,
  type QuotationReadonlyCostLine,
  type QuotationReadonlyMaterialLine,
} from "@/components/project-quotation-estimator";
import { formatMaterialSku } from "@/domain/material-sku";
import type { CostingLineStatus, MaterialUnit } from "@/domain/project-costing";
import type { ExpenseCategory } from "@/domain/transaction-types";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";
import { updateProjectAction } from "../../actions";

type EditProjectPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; quotation?: string }>;
};

type ProjectEditRow = {
  deadline_date: string | null;
  estimated_cost_amount: number;
  id: string;
  name: string;
  notes: string | null;
  project_type: string | null;
  quoted_amount: number;
  status: ProjectStatus;
};

type StockBalanceOptionRow = {
  average_unit_cost: number;
  available_quantity: number;
  material_item_id: string;
  material_items: {
    color: string | null;
    name: string;
    sku_code: string | null;
    width_cm: number | null;
  } | null;
  unit: MaterialUnit;
};

type ProjectCostingRow = {
  id: string;
  notes: string | null;
  rent_multiplier: number;
  sell_multiplier: number;
  target_margin_percent: number;
};

type CostingMaterialLineRow = {
  description: string | null;
  id: string;
  line_cost: number;
  manual_material_name: string | null;
  material_item_id: string | null;
  material_items: {
    color: string | null;
    name: string;
    sku_code: string | null;
    width_cm: number | null;
  } | null;
  status: CostingLineStatus;
  unit: MaterialUnit;
  unit_cost_snapshot: number;
  used_quantity: number;
};

type CostingCostLineRow = {
  amount: number;
  category: ExpenseCategory;
  id: string;
  label: string;
  notes: string | null;
  paid_to: string | null;
  status: CostingLineStatus;
};

export default async function EditProjectPage({
  params,
  searchParams,
}: EditProjectPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const business = await requireCurrentBusiness();
  const ledger = await createClient();

  const [
    { data: project, error: projectError },
    { data: stockBalances, error: stockBalancesError },
    { data: projectCosting, error: costingError },
  ] = await Promise.all([
    ledger
      .from("projects")
      .select(
        "id, name, project_type, status, quoted_amount, estimated_cost_amount, deadline_date, notes",
      )
      .eq("business_id", business.id)
      .eq("id", id)
      .single<ProjectEditRow>(),
    ledger
      .from("material_stock_balances")
      .select(
        "material_item_id, unit, available_quantity, average_unit_cost, material_items!material_stock_balances_material_item_id_fkey(name, color, sku_code, width_cm)",
      )
      .eq("business_id", business.id)
      .order("updated_at", { ascending: false })
      .returns<StockBalanceOptionRow[]>(),
    ledger
      .from("project_costings")
      .select("id, rent_multiplier, sell_multiplier, target_margin_percent, notes")
      .eq("business_id", business.id)
      .eq("project_id", id)
      .is("archived_at", null)
      .maybeSingle<ProjectCostingRow>(),
  ]);

  const firstError = projectError ?? stockBalancesError ?? costingError;

  if (firstError) {
    throw new Error(firstError.message);
  }

  if (!project) {
    notFound();
  }

  const [
    { data: materialLines, error: materialLinesError },
    { data: costLines, error: costLinesError },
  ] = projectCosting
    ? await Promise.all([
        ledger
          .from("project_costing_material_lines")
          .select(
            "id, manual_material_name, material_item_id, description, used_quantity, unit, unit_cost_snapshot, line_cost, status, material_items!project_costing_material_lines_material_item_id_fkey(name, color, sku_code, width_cm)",
          )
          .eq("business_id", business.id)
          .eq("costing_id", projectCosting.id)
          .order("created_at", { ascending: true })
          .returns<CostingMaterialLineRow[]>(),
        ledger
          .from("project_costing_cost_lines")
          .select("id, label, category, amount, paid_to, notes, status")
          .eq("business_id", business.id)
          .eq("costing_id", projectCosting.id)
          .order("created_at", { ascending: true })
          .returns<CostingCostLineRow[]>(),
      ])
    : [
        { data: [] as CostingMaterialLineRow[], error: null },
        { data: [] as CostingCostLineRow[], error: null },
      ];

  const lineError = materialLinesError ?? costLinesError;

  if (lineError) {
    throw new Error(lineError.message);
  }

  const stockOptions: QuotationMaterialOption[] = (stockBalances ?? [])
    .filter((balance) => balance.material_items)
    .map((balance) => ({
      averageUnitCost: Number(balance.average_unit_cost),
      availableQuantity: Number(balance.available_quantity),
      color: balance.material_items?.color ?? null,
      materialItemId: balance.material_item_id,
      name: balance.material_items?.name ?? "Bahan",
      skuCode: balance.material_items?.sku_code ?? null,
      unit: balance.unit,
      widthCm: balance.material_items?.width_cm ?? null,
    }));
  const initialMaterialLines: QuotationDraftMaterialLine[] = (materialLines ?? [])
    .filter((line) => line.status === "draft")
    .map((line) => ({
      description: line.description ?? "",
      manualMaterialName: line.manual_material_name ?? "",
      materialItemId: line.material_item_id,
      source: line.material_item_id ? "stock" : "manual",
      unit: line.unit,
      unitCostSnapshot: Number(line.unit_cost_snapshot),
      usedQuantity: Number(line.used_quantity),
    }));
  const readonlyMaterialLines: QuotationReadonlyMaterialLine[] = (materialLines ?? [])
    .filter((line) => line.status === "saved")
    .map((line) => ({
      description: line.description,
      label: line.material_items
        ? formatMaterialSku({
            color: line.material_items.color,
            name: line.material_items.name,
            skuCode: line.material_items.sku_code,
            widthCm: line.material_items.width_cm,
          })
        : line.manual_material_name ?? "Bahan manual",
      lineCost: Number(line.line_cost),
      unit: line.unit,
      unitCostSnapshot: Number(line.unit_cost_snapshot),
      usedQuantity: Number(line.used_quantity),
    }));
  const initialCostLines: QuotationDraftCostLine[] = (costLines ?? [])
    .filter((line) => line.status === "draft")
    .map((line) => ({
      amount: Number(line.amount),
      category: line.category,
      label: line.label,
      notes: line.notes ?? "",
      paidTo: line.paid_to ?? "",
    }));
  const readonlyCostLines: QuotationReadonlyCostLine[] = (costLines ?? [])
    .filter((line) => line.status === "saved")
    .map((line) => ({
      amount: Number(line.amount),
      category: line.category,
      label: line.label,
      paidTo: line.paid_to ?? "",
    }));
  const hasQuotationLines =
    initialMaterialLines.length +
      readonlyMaterialLines.length +
      initialCostLines.length +
      readonlyCostLines.length >
    0;
  const shouldOpenQuotation = query.quotation === "1";

  return (
    <>
      <header className="page-header">
        <div>
          <p className="page-kicker">Update status dan angka proyek</p>
          <h1>Edit proyek</h1>
        </div>
      </header>

      <ActionForm className="card form-grid" action={updateProjectAction}>
        <input name="projectId" type="hidden" value={project.id} />

        {query.error ? (
          <p className="status status-danger field-full">{query.error}</p>
        ) : null}

        <div className="field">
          <label htmlFor="name">Nama proyek</label>
          <input
            className="input"
            defaultValue={project.name}
            id="name"
            name="name"
            required
          />
        </div>

        <div className="field">
          <label htmlFor="projectType">Tipe proyek</label>
          <input
            className="input"
            defaultValue={project.project_type ?? ""}
            id="projectType"
            name="projectType"
          />
        </div>

        <div className="field">
          <label htmlFor="status">Status</label>
          <select
            className="select"
            defaultValue={project.status}
            id="status"
            name="status"
            required
          >
            {projectStatuses.map((status) => (
              <option key={status} value={status}>
                {projectStatusLabels[status]}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="deadlineDate">Deadline</label>
          <input
            className="input"
            defaultValue={project.deadline_date ?? ""}
            id="deadlineDate"
            name="deadlineDate"
            type="date"
          />
        </div>

        <ProjectQuotationEstimator
          defaultEstimatedCostAmount={Number(project.estimated_cost_amount)}
          defaultQuotedAmount={Number(project.quoted_amount)}
          idPrefix="edit-project"
          initialCosting={
            projectCosting
              ? {
                  notes: projectCosting.notes,
                  rentMultiplier: Number(projectCosting.rent_multiplier),
                  sellMultiplier: Number(projectCosting.sell_multiplier),
                  targetMarginPercent: Number(projectCosting.target_margin_percent),
                }
              : undefined
          }
          initialCostLines={initialCostLines}
          initialMaterialLines={initialMaterialLines}
          initialMode={shouldOpenQuotation || hasQuotationLines ? "quotation" : "manual"}
          readonlyCostLines={readonlyCostLines}
          readonlyMaterialLines={readonlyMaterialLines}
          stockOptions={stockOptions}
        />

        <div className="field field-full">
          <label htmlFor="notes">Catatan</label>
          <textarea
            className="textarea"
            defaultValue={project.notes ?? ""}
            id="notes"
            name="notes"
          />
        </div>

        <div className="form-actions field-full">
          <button className="button" type="submit">
            Simpan Perubahan
          </button>
        </div>
      </ActionForm>
    </>
  );
}
