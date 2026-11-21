"use client";

import { useSearchParams } from "next/navigation";
import { useSessionResource, useRefreshSessionResource } from "@/components/session-resource-provider";
import type { MaterialsSnapshot } from "@/lib/materials/snapshot";
import { ActionForm } from "@/components/action-form";
import { createStockPurchaseAction } from "@/app/(app)/materials/actions";
import { CreateSkuForm } from "./create-sku-form";
import { CreateStockPurchaseForm } from "./create-stock-purchase-form";
import { MaterialSkuDialog } from "@/components/material-sku-dialog";
import { MoneyInput } from "@/components/money-input";
import { PendingSubmitButton } from "@/components/pending-submit-button";
import { StockPurchaseDialog } from "@/components/stock-purchase-dialog";
import { CreateMaterialNeedForm } from "./create-material-need-form";
import { MaterialNeedStatusForm } from "@/components/material-need-status-form";
import { formatMaterialSku } from "@/domain/material-sku";
import { materialUnitLabels, materialUnits } from "@/domain/project-costing";
import { formatRupiah } from "@/lib/format";

type MaterialItemRow = MaterialsSnapshot["items"][number];
type StockBalanceRow = MaterialsSnapshot["balances"][number];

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
    <CreateSkuForm draftKey={idPrefix} nextStep={nextStep}>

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
    </CreateSkuForm>
  );
}

function StockPurchaseForm({
  error,
  idPrefix,
  items,
  safeRetry,
}: {
  error?: string;
  idPrefix: string;
  items: MaterialItemRow[];
  safeRetry: boolean;
}) {
  const refresh = useRefreshSessionResource();
  const fields = <>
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
    </>;
  if (safeRetry) return <CreateStockPurchaseForm draftKey={idPrefix} dialog={idPrefix === "purchase-modal"}>{fields}</CreateStockPurchaseForm>;
  return <ActionForm onSettled={() => void refresh("/api/materials")} action={createStockPurchaseAction} className="form-stack">
      {fields}
      <div className="form-actions">
        <PendingSubmitButton className="button" pendingLabel="Mencatat...">
          Catat Pembelian
        </PendingSubmitButton>
      </div>
    </ActionForm>
  ;
}

export default function MaterialsClient() {
  const params = useSearchParams();
  const { data, error, sessionChanged, refresh } = useSessionResource<MaterialsSnapshot & { role: string; safeStockPurchaseRetry: boolean }>("/api/materials");
  const { items = [], balances = [], purchases = [], projects = [], materialNeeds = [], totalStockValue = 0, totalAvailableSkus = 0 } = data ?? {};
  return (
    <>
      {error ? <div className="status status-warning" role="alert">{data ? "Menampilkan data terakhir. " : ""}{error} <button className="button-secondary" onClick={() => sessionChanged ? window.location.reload() : void refresh()} type="button">{sessionChanged ? "Muat ulang" : "Coba lagi"}</button></div> : null}
      {!data && !error ? <p role="status">Memuat bahan…</p> : null}
      {data ? <>
      {params.get("createSku") ? (
        <MaterialSkuDialog>
          <MaterialItemForm
            error={params.get("error") ?? undefined}
            idPrefix="sku-modal"
            nextStep="purchaseStock"
          />
        </MaterialSkuDialog>
      ) : null}

      {params.get("purchaseStock") ? (
        <StockPurchaseDialog>
          {data.role === "owner" ? (
            items.length > 0 ? (
              <StockPurchaseForm
                error={params.get("error") ?? undefined}
                idPrefix="purchase-modal"
                items={items}
                safeRetry={data.safeStockPurchaseRetry}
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
            <CreateMaterialNeedForm projects={projects} />
          ) : <p className="muted">Buat proyek sebelum mencatat kebutuhan bahan.</p>}
          <p className="muted">Tracker kesiapan ini tidak mengubah stock, HPP, atau pengeluaran.</p>
        </article>
        <article className="card">
          <div className="section-heading"><div><p className="muted">Perencanaan operasional</p><h2>Kebutuhan bahan proyek</h2></div><span className="status status-info">{materialNeeds?.length ?? 0} item</span></div>
          {materialNeeds?.length ? <div className="list">{materialNeeds.map((need) => (
            <div className="row" key={need.id}>
              <div><strong>{need.name}</strong><p className="muted">{need.projects?.name ?? "Proyek"}{need.quantity ? ` · ${Number(need.quantity)} ${need.unit ?? ""}` : ""}{need.target_date ? ` · target ${new Date(`${need.target_date}T00:00:00`).toLocaleDateString("id-ID")}` : ""}</p>{need.notes ? <p className="muted">{need.notes}</p> : null}</div>
              <MaterialNeedStatusForm needId={need.id} projectId={need.project_id} status={need.status} updatedAt={need.updated_at} name={need.name} />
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
          {data.role === "owner" ? (
            items.length > 0 ? (
              <StockPurchaseForm idPrefix="purchase-inline" items={items} safeRetry={data.safeStockPurchaseRetry} />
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
      </> : null}
    </>
  );
}
