import { ActionForm } from "@/components/action-form";
import { createMaterialItemAction, createStockPurchaseAction } from "@/app/(app)/materials/actions";
import { MaterialSkuDialog } from "@/components/material-sku-dialog";
import { MoneyInput } from "@/components/money-input";
import { PendingSubmitButton } from "@/components/pending-submit-button";
import { StockPurchaseDialog } from "@/components/stock-purchase-dialog";
import { createMaterialNeedAction, updateMaterialNeedStatusAction } from "@/app/(app)/workspace/actions";
import { materialNeedStatusLabels, materialNeedStatuses, type MaterialNeedStatus } from "@/domain/atelier-production";
import { formatMaterialSku } from "@/domain/material-sku";
import { materialUnitLabels, materialUnits, type MaterialUnit } from "@/domain/project-costing";
import { requireCurrentBusiness } from "@/lib/business-context";
import { formatRupiah } from "@/lib/format";
import { createClient } from "@/lib/neon/server";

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
};

function stockForItem(item: MaterialItemRow, balances: StockBalanceRow[]) {
  return balances.find((balance) => balance.material_item_id === item.id);
}

function MaterialItemForm({
  error,
  idPrefix,
  nextStep,
}: {
  error?: string;
  idPrefix: string;
  nextStep?: "purchaseStock";
}) {
  return (
    <ActionForm action={createMaterialItemAction} className="form-stack">
      {nextStep ? <input name="nextStep" type="hidden" value={nextStep} /> : null}

      {error ? (
        <p className="status status-danger field-full">{error}</p>
      ) : null}

      <div className="field">
        <label htmlFor={`${idPrefix}-materialName`}>Fabric name</label>
        <input
          className="input"
          id={`${idPrefix}-materialName`}
          name="name"
          placeholder="Lace utama, satin silk, organza"
          required
        />
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor={`${idPrefix}-materialColor`}>Color</label>
          <input
            className="input"
            id={`${idPrefix}-materialColor`}
            name="color"
            placeholder="Ivory, broken white, maroon"
            required
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-materialSkuCode`}>Code</label>
          <input
            className="input"
            id={`${idPrefix}-materialSkuCode`}
            name="skuCode"
            placeholder="A-120, BW-09"
            required
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-materialWidthCm`}>Lebar (cm)</label>
          <input
            className="input"
            id={`${idPrefix}-materialWidthCm`}
            min="0.01"
            name="widthCm"
            placeholder="150"
            required
            step="0.01"
            type="number"
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-primaryUnit`}>Unit utama</label>
          <select
            className="select"
            id={`${idPrefix}-primaryUnit`}
            name="primaryUnit"
            required
          >
            {materialUnits.map((unit) => (
              <option key={unit} value={unit}>
                {materialUnitLabels[unit]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-materialNotes`}>Catatan</label>
        <textarea
          className="textarea"
          id={`${idPrefix}-materialNotes`}
          name="notes"
        />
      </div>
      <div className="form-actions">
        <PendingSubmitButton className="button" pendingLabel="Menyimpan...">
          Simpan SKU
        </PendingSubmitButton>
      </div>
    </ActionForm>
  );
}

function StockPurchaseForm({
  error,
  idPrefix,
  items,
}: {
  error?: string;
  idPrefix: string;
  items: MaterialItemRow[];
}) {
  return (
    <ActionForm action={createStockPurchaseAction} className="form-stack">
      {error ? (
        <p className="status status-danger field-full">{error}</p>
      ) : null}

      <div className="field">
        <label htmlFor={`${idPrefix}-materialItemId`}>SKU bahan</label>
        <select
          className="select"
          id={`${idPrefix}-materialItemId`}
          name="materialItemId"
          required
        >
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {formatMaterialSku({
                color: item.color,
                name: item.name,
                skuCode: item.sku_code,
                widthCm: item.width_cm,
              })}{" "}
              / {materialUnitLabels[item.primary_unit]}
            </option>
          ))}
        </select>
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor={`${idPrefix}-supplierName`}>Toko/supplier</label>
          <input
            className="input"
            id={`${idPrefix}-supplierName`}
            name="supplierName"
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-purchasedQuantity`}>Qty beli</label>
          <input
            className="input"
            id={`${idPrefix}-purchasedQuantity`}
            min="0.001"
            name="purchasedQuantity"
            required
            step="0.001"
            type="number"
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-totalCost`}>Total beli</label>
          <MoneyInput id={`${idPrefix}-totalCost`} name="totalCost" required />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-purchasedAt`}>Tanggal beli</label>
          <input
            className="input"
            defaultValue={new Date().toISOString().slice(0, 10)}
            id={`${idPrefix}-purchasedAt`}
            name="purchasedAt"
            required
            type="date"
          />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-purchaseNotes`}>Catatan</label>
        <textarea
          className="textarea"
          id={`${idPrefix}-purchaseNotes`}
          name="notes"
        />
      </div>
      <div className="form-actions">
        <PendingSubmitButton className="button" pendingLabel="Mencatat...">
          Catat Pembelian
        </PendingSubmitButton>
      </div>
    </ActionForm>
  );
}

type MaterialsPageProps = {
  searchParams: Promise<{
    createSku?: string;
    error?: string;
    purchaseStock?: string;
  }>;
};

export default async function MaterialsPage({ searchParams }: MaterialsPageProps) {
  const params = await searchParams;
  const business = await requireCurrentBusiness();
  const ledger = await createClient();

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
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .returns<MaterialItemRow[]>(),
    ledger
      .from("material_stock_balances")
      .select(
        "id, material_item_id, unit, available_quantity, average_unit_cost, total_value, material_items!material_stock_balances_material_item_id_fkey(name, color, sku_code, width_cm, primary_unit)",
      )
      .eq("business_id", business.id)
      .order("updated_at", { ascending: false })
      .returns<StockBalanceRow[]>(),
    ledger
      .from("material_stock_purchases")
      .select(
        "id, supplier_name, unit, purchased_quantity, total_cost, unit_cost, purchased_at, material_items!material_stock_purchases_material_item_id_fkey(name, color, sku_code, width_cm)",
      )
      .eq("business_id", business.id)
      .order("purchased_at", { ascending: false })
      .limit(8)
      .returns<StockPurchaseRow[]>(),
    ledger.from("projects").select("id, name").eq("business_id", business.id).order("name", { ascending: true }).returns<ProjectOption[]>(),
    ledger.from("project_material_needs").select("id, project_id, name, quantity, unit, status, target_date, notes, projects(name)")
      .eq("business_id", business.id).order("target_date", { ascending: true }).returns<MaterialNeedRow[]>(),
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

  return (
    <>
      {params.createSku ? (
        <MaterialSkuDialog>
          <MaterialItemForm
            error={params.error}
            idPrefix="sku-modal"
            nextStep="purchaseStock"
          />
        </MaterialSkuDialog>
      ) : null}

      {params.purchaseStock ? (
        <StockPurchaseDialog>
          {business.role === "owner" ? (
            items.length > 0 ? (
              <StockPurchaseForm
                error={params.error}
                idPrefix="purchase-modal"
                items={items}
              />
            ) : (
              <p className="muted">
                Buat SKU bahan dulu, lalu catat pembelian stock.
              </p>
            )
          ) : (
            <p className="muted">
              Staff bisa melihat stock. Pembelian stock dicatat oleh owner.
            </p>
          )}
        </StockPurchaseDialog>
      ) : null}

      <header className="page-header">
        <div>
          <p className="page-kicker">Gudang bahan</p>
          <h1>Stock Bahan</h1>
        </div>
      </header>

      <section className="kpi-grid" aria-label="Ringkasan stock">
        <article className="kpi-card kpi-card-blue">
          <div className="kpi-label">SKU tersedia</div>
          <div className="kpi-value">{totalAvailableSkus}</div>
        </article>
        <article className="kpi-card kpi-card-green">
          <div className="kpi-label">Nilai stock</div>
          <div className="kpi-value">{formatRupiah(totalStockValue)}</div>
        </article>
        <article className="kpi-card kpi-card-violet">
          <div className="kpi-label">Katalog bahan</div>
          <div className="kpi-value">{items.length}</div>
        </article>
      </section>

      <section className="content-grid">
        <article className="card">
          <div className="section-heading"><div><p className="muted">Kesiapan produksi</p><h2>Tambah kebutuhan bahan</h2></div></div>
          {projects?.length ? (
            <ActionForm action={createMaterialNeedAction} className="form-grid">
              <label className="field field-full"><span>Proyek</span><select className="input" name="projectId" required>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
              <label className="field"><span>Bahan yang dibutuhkan</span><input className="input" name="name" placeholder="Contoh: lace ivory" required /></label>
              <label className="field"><span>Jumlah</span><input className="input" name="quantity" type="number" min="0.001" step="0.001" /></label>
              <label className="field"><span>Satuan</span><input className="input" name="unit" placeholder="meter, pcs" /></label>
              <label className="field"><span>Target tersedia</span><input className="input" name="targetDate" type="date" /></label>
              <label className="field"><span>Status</span><select className="input" defaultValue="planned" name="status">{materialNeedStatuses.map((status) => <option key={status} value={status}>{materialNeedStatusLabels[status]}</option>)}</select></label>
              <label className="field field-full"><span>Catatan</span><input className="input" name="notes" /></label>
              <button className="button field-full" type="submit">Simpan kebutuhan</button>
            </ActionForm>
          ) : <p className="muted">Buat proyek sebelum mencatat kebutuhan bahan.</p>}
          <p className="muted">Tracker kesiapan ini tidak mengubah stock, HPP, atau pengeluaran.</p>
        </article>
        <article className="card">
          <div className="section-heading"><div><p className="muted">Perencanaan operasional</p><h2>Kebutuhan bahan proyek</h2></div><span className="status status-info">{materialNeeds?.length ?? 0} item</span></div>
          {materialNeeds?.length ? <div className="list">{materialNeeds.map((need) => (
            <div className="row" key={need.id}>
              <div><strong>{need.name}</strong><p className="muted">{need.projects?.name ?? "Proyek"}{need.quantity ? ` · ${Number(need.quantity)} ${need.unit ?? ""}` : ""}{need.target_date ? ` · target ${new Date(`${need.target_date}T00:00:00`).toLocaleDateString("id-ID")}` : ""}</p>{need.notes ? <p className="muted">{need.notes}</p> : null}</div>
              <ActionForm action={updateMaterialNeedStatusAction} className="inline-form"><input name="needId" type="hidden" value={need.id} /><input name="projectId" type="hidden" value={need.project_id} /><select aria-label={`Status ${need.name}`} className="input" defaultValue={need.status} name="status">{materialNeedStatuses.map((status) => <option key={status} value={status}>{materialNeedStatusLabels[status]}</option>)}</select><button className="button-secondary" type="submit">Update</button></ActionForm>
            </div>
          ))}</div> : <p className="muted">Belum ada kebutuhan bahan operasional.</p>}
        </article>
      </section>

      <section className="content-grid">
        <article className="card">
          <h2>Tambah SKU bahan</h2>
          <MaterialItemForm idPrefix="sku-inline" />
        </article>

        <article className="card">
          <h2>Catat pembelian stock</h2>
          {business.role === "owner" ? (
            items.length > 0 ? (
              <StockPurchaseForm idPrefix="purchase-inline" items={items} />
            ) : (
              <p className="muted">
                Buat SKU bahan dulu, lalu catat pembelian stock.
              </p>
            )
          ) : (
            <p className="muted">
              Staff bisa melihat stock. Pembelian stock dicatat oleh owner.
            </p>
          )}
        </article>
      </section>

      <section className="content-grid">
        <article className="card">
          <div className="section-heading">
            <h2>Stock sekarang</h2>
            <span className="status status-info">{balances.length} SKU</span>
          </div>
          {items.length > 0 ? (
            <div className="list">
              {items.map((item) => {
                const balance = stockForItem(item, balances);

                return (
                  <div className="row" key={item.id}>
                    <div>
                      <strong>
                        {formatMaterialSku({
                          color: item.color,
                          name: item.name,
                          skuCode: item.sku_code,
                          widthCm: item.width_cm,
                        })}
                      </strong>
                      <p className="muted">
                        Tersedia {Number(balance?.available_quantity ?? 0)}{" "}
                        {materialUnitLabels[item.primary_unit]} / HPP rata-rata{" "}
                        {formatRupiah(Number(balance?.average_unit_cost ?? 0))}
                      </p>
                      {item.notes ? <p className="muted">{item.notes}</p> : null}
                    </div>
                    <strong>{formatRupiah(Number(balance?.total_value ?? 0))}</strong>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="muted">Belum ada SKU bahan.</p>
          )}
        </article>

        <article className="card">
          <div className="section-heading">
            <h2>Pembelian terbaru</h2>
            <span className="status status-info">{purchases.length} transaksi</span>
          </div>
          {purchases.length > 0 ? (
            <div className="list">
              {purchases.map((purchase) => (
                <div className="row" key={purchase.id}>
                  <div>
                    <strong>
                      {purchase.material_items
                        ? formatMaterialSku({
                            color: purchase.material_items.color,
                            name: purchase.material_items.name,
                            skuCode: purchase.material_items.sku_code,
                            widthCm: purchase.material_items.width_cm,
                          })
                        : "SKU bahan"}
                    </strong>
                    <p className="muted">
                      {new Date(purchase.purchased_at).toLocaleDateString("id-ID")}{" "}
                      / {purchase.supplier_name || "Toko belum diisi"}
                    </p>
                    <p className="muted">
                      {Number(purchase.purchased_quantity)}{" "}
                      {materialUnitLabels[purchase.unit]} / HPP{" "}
                      {formatRupiah(Number(purchase.unit_cost))} per{" "}
                      {materialUnitLabels[purchase.unit]}
                    </p>
                  </div>
                  <strong>{formatRupiah(Number(purchase.total_cost))}</strong>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">Belum ada pembelian stock.</p>
          )}
        </article>
      </section>
    </>
  );
}
