import { ActionForm } from "@/components/action-form";
import {
  projectStatusLabels,
  projectStatuses,
  type ProjectStatus,
} from "@/domain/project-status";
import {
  ProjectQuotationEstimator,
  type QuotationMaterialOption,
} from "@/components/project-quotation-estimator";
import type { MaterialUnit } from "@/domain/project-costing";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";
import { createProjectAction } from "../actions";

type ClientOption = {
  id: string;
  name: string;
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

type NewProjectPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function NewProjectPage({
  searchParams,
}: NewProjectPageProps) {
  const params = await searchParams;
  const business = await requireCurrentBusiness();
  const ledger = await createClient();
  const [
    { data: clients, error: clientsError },
    { data: stockBalances, error: stockBalancesError },
  ] = await Promise.all([
    ledger
      .from("clients")
      .select("id, name")
      .eq("business_id", business.id)
      .order("name", { ascending: true })
      .returns<ClientOption[]>(),
    ledger
      .from("material_stock_balances")
      .select(
        "material_item_id, unit, available_quantity, average_unit_cost, material_items!material_stock_balances_material_item_id_fkey(name, color, sku_code, width_cm)",
      )
      .eq("business_id", business.id)
      .order("updated_at", { ascending: false })
      .returns<StockBalanceOptionRow[]>(),
  ]);

  const firstError = clientsError ?? stockBalancesError;

  if (firstError) {
    throw new Error(firstError.message);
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

  return (
    <>
      <header className="page-header">
        <div>
          <p className="muted">Quote, deposit, produksi, delivery</p>
          <h1>Proyek baru</h1>
        </div>
      </header>

      <ActionForm className="card form-grid" action={createProjectAction}>
        {params.error ? (
          <p className="status status-danger field-full">{params.error}</p>
        ) : null}

        <div className="field">
          <label htmlFor="clientId">Klien</label>
          <select className="select" id="clientId" name="clientId" required>
            <option value="">Pilih klien</option>
            {(clients ?? []).map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="name">Nama proyek</label>
          <input
            className="input"
            id="name"
            name="name"
            placeholder="Contoh: Wedding dress akad"
            required
          />
        </div>

        <div className="field">
          <label htmlFor="projectType">Tipe proyek</label>
          <input
            className="input"
            id="projectType"
            name="projectType"
            placeholder="Kebaya, dress, suit"
          />
        </div>

        <div className="field">
          <label htmlFor="status">Status</label>
          <select
            className="select"
            defaultValue="inquiry"
            id="status"
            name="status"
            required
          >
            {projectStatuses.map((status) => (
              <option key={status} value={status}>
                {projectStatusLabels[status as ProjectStatus]}
              </option>
            ))}
          </select>
        </div>

        <ProjectQuotationEstimator
          idPrefix="new-project"
          stockOptions={stockOptions}
        />

        <div className="field">
          <label htmlFor="deadlineDate">Deadline</label>
          <input
            className="input"
            id="deadlineDate"
            name="deadlineDate"
            type="date"
          />
        </div>

        <div className="field field-full">
          <label htmlFor="notes">Catatan</label>
          <textarea className="textarea" id="notes" name="notes" />
        </div>

        <div className="form-actions field-full">
          <button
            className="button"
            disabled={(clients ?? []).length === 0}
            type="submit"
          >
            Simpan Proyek
          </button>
          {(clients ?? []).length === 0 ? (
            <p className="muted">
              Buat klien dulu sebelum membuat proyek pertama.
            </p>
          ) : null}
        </div>
      </ActionForm>
    </>
  );
}
