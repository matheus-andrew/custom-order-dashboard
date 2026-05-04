import { createMaterialItemAction, createStockPurchaseAction } from "@/app/(app)/materials/actions";
import { MoneyInput } from "@/components/money-input";
import { formatMaterialSku } from "@/domain/material-sku";
import { materialUnitLabels, materialUnits, type MaterialUnit } from "@/domain/project-costing";
import { requireCurrentBusiness } from "@/lib/business-context";
import { formatRupiah } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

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

function stockForItem(item: MaterialItemRow, balances: StockBalanceRow[]) {
  return balances.find((balance) => balance.material_item_id === item.id);
}

export default async function MaterialsPage() {
  const business = await requireCurrentBusiness();
  const supabase = await createClient();

  const [
    { data: materialItems, error: materialItemsError },
    { data: stockBalances, error: stockBalancesError },
    { data: stockPurchases, error: stockPurchasesError },
  ] = await Promise.all([
    supabase
      .from("material_items")
      .select("id, name, category, color, sku_code, width_cm, primary_unit, notes")
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .returns<MaterialItemRow[]>(),
    supabase
      .from("material_stock_balances")
      .select(
        "id, material_item_id, unit, available_quantity, average_unit_cost, total_value, material_items(name, color, sku_code, width_cm, primary_unit)",
      )
      .eq("business_id", business.id)
      .order("updated_at", { ascending: false })
      .returns<StockBalanceRow[]>(),
    supabase
      .from("material_stock_purchases")
      .select(
        "id, supplier_name, unit, purchased_quantity, total_cost, unit_cost, purchased_at, material_items(name, color, sku_code, width_cm)",
      )
      .eq("business_id", business.id)
      .order("purchased_at", { ascending: false })
      .limit(8)
      .returns<StockPurchaseRow[]>(),
  ]);

  const firstError = materialItemsError ?? stockBalancesError ?? stockPurchasesError;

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
          <h2>Tambah SKU bahan</h2>
          <form action={createMaterialItemAction} className="form-stack">
            <div className="field">
              <label htmlFor="materialName">Fabric name</label>
              <input
                className="input"
                id="materialName"
                name="name"
                placeholder="Lace utama, satin silk, organza"
                required
              />
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="materialColor">Color</label>
                <input
                  className="input"
                  id="materialColor"
                  name="color"
                  placeholder="Ivory, broken white, maroon"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="materialSkuCode">Code</label>
                <input
                  className="input"
                  id="materialSkuCode"
                  name="skuCode"
                  placeholder="A-120, BW-09"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="materialWidthCm">Lebar (cm)</label>
                <input
                  className="input"
                  id="materialWidthCm"
                  min="0.01"
                  name="widthCm"
                  placeholder="150"
                  required
                  step="0.01"
                  type="number"
                />
              </div>
              <div className="field">
                <label htmlFor="primaryUnit">Unit utama</label>
                <select className="select" id="primaryUnit" name="primaryUnit" required>
                  {materialUnits.map((unit) => (
                    <option key={unit} value={unit}>
                      {materialUnitLabels[unit]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="materialNotes">Catatan</label>
              <textarea className="textarea" id="materialNotes" name="notes" />
            </div>
            <div className="form-actions">
              <button className="button" type="submit">
                Simpan SKU
              </button>
            </div>
          </form>
        </article>

        <article className="card">
          <h2>Catat pembelian stock</h2>
          {business.role === "owner" ? (
            items.length > 0 ? (
              <form action={createStockPurchaseAction} className="form-stack">
                <div className="field">
                  <label htmlFor="materialItemId">SKU bahan</label>
                  <select
                    className="select"
                    id="materialItemId"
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
                    <label htmlFor="supplierName">Toko/supplier</label>
                    <input className="input" id="supplierName" name="supplierName" />
                  </div>
                  <div className="field">
                    <label htmlFor="purchasedQuantity">Qty beli</label>
                    <input
                      className="input"
                      id="purchasedQuantity"
                      min="0.001"
                      name="purchasedQuantity"
                      required
                      step="0.001"
                      type="number"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="totalCost">Total beli</label>
                    <MoneyInput id="totalCost" name="totalCost" required />
                  </div>
                  <div className="field">
                    <label htmlFor="purchasedAt">Tanggal beli</label>
                    <input
                      className="input"
                      defaultValue={new Date().toISOString().slice(0, 10)}
                      id="purchasedAt"
                      name="purchasedAt"
                      required
                      type="date"
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="purchaseNotes">Catatan</label>
                  <textarea className="textarea" id="purchaseNotes" name="notes" />
                </div>
                <div className="form-actions">
                  <button className="button" type="submit">
                    Catat Pembelian
                  </button>
                </div>
              </form>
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
