"use client";

import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { formatMaterialSku } from "@/domain/material-sku";
import {
  calculateQuotationProjectAmounts,
  defaultCostLineLabels,
  materialUnitLabels,
  materialUnits,
  type MaterialUnit,
} from "@/domain/project-costing";
import {
  expenseCategories,
  expenseCategoryLabels,
  type ExpenseCategory,
} from "@/domain/transaction-types";
import { formatRupiah } from "@/lib/format";
import { useSessionDraft } from "@/components/session-resource-provider";

export type EstimationMode = "manual" | "quotation";

export type QuotationMaterialOption = {
  averageUnitCost: number;
  availableQuantity: number;
  color: string | null;
  materialItemId: string;
  name: string;
  skuCode: string | null;
  unit: MaterialUnit;
  widthCm: number | null;
};

export type QuotationDraftMaterialLine = {
  description?: string | null;
  manualMaterialName?: string | null;
  materialItemId?: string | null;
  source?: MaterialLineSource;
  unit?: MaterialUnit;
  unitCostSnapshot?: number;
  usedQuantity: number;
};

export type QuotationReadonlyMaterialLine = {
  description?: string | null;
  label: string;
  lineCost: number;
  unit: MaterialUnit;
  unitCostSnapshot: number;
  usedQuantity: number;
};

export type QuotationDraftCostLine = {
  amount: number;
  category: ExpenseCategory;
  label: string;
  notes?: string | null;
  paidTo?: string | null;
};

export type QuotationReadonlyCostLine = {
  amount: number;
  category: ExpenseCategory;
  label: string;
  paidTo?: string | null;
};

type DraftMaterialLineState = {
  description: string;
  key: string;
  manualMaterialName: string;
  manualUnit: MaterialUnit;
  manualUnitCost: string;
  materialItemId: string;
  source: MaterialLineSource;
  usedQuantity: string;
};

type DraftCostLineState = {
  amount: string;
  category: ExpenseCategory;
  key: string;
  label: string;
  notes: string;
  paidTo: string;
};

type ProjectQuotationEstimatorProps = {
  defaultEstimatedCostAmount?: number;
  defaultQuotedAmount?: number;
  idPrefix: string;
  initialCostLines?: QuotationDraftCostLine[];
  initialCosting?: {
    notes?: string | null;
    rentMultiplier: number;
    sellMultiplier: number;
    targetMarginPercent: number;
  };
  initialMaterialLines?: QuotationDraftMaterialLine[];
  initialMode?: EstimationMode;
  readonlyCostLines?: QuotationReadonlyCostLine[];
  readonlyMaterialLines?: QuotationReadonlyMaterialLine[];
  stockOptions: QuotationMaterialOption[];
  draftKey?: string;
};

type MaterialLineSource = "stock" | "manual";

type QuotationPreview = {
  estimatedCostAmount: number;
  quotedAmount: number;
  rentSuggestion: number;
  sellSuggestion: number;
  targetMarginPrice: number;
};

type ProjectQuotationWorksheetProps = {
  addCostLine: () => void;
  addMaterialLine: () => void;
  costLines: DraftCostLineState[];
  idPrefix: string;
  materialLines: DraftMaterialLineState[];
  optionById: Map<string, QuotationMaterialOption>;
  quotePreview: QuotationPreview;
  quotationNotes: string;
  readonlyCostLines: QuotationReadonlyCostLine[];
  readonlyMaterialLines: QuotationReadonlyMaterialLine[];
  rentMultiplier: number;
  sellMultiplier: number;
  setCostLines: Dispatch<SetStateAction<DraftCostLineState[]>>;
  setMaterialLines: Dispatch<SetStateAction<DraftMaterialLineState[]>>;
  setQuoteFinalAmount: (value: number) => void;
  setQuotationNotes: (value: string) => void;
  setRentMultiplier: (value: number) => void;
  setSellMultiplier: (value: number) => void;
  setTargetMarginPercent: (value: number) => void;
  stockOptions: QuotationMaterialOption[];
  targetMarginPercent: number;
};

function digitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

function formatRupiahInput(value: string) {
  const digits = digitsOnly(value);

  if (!digits) {
    return "";
  }

  return `Rp ${Number(digits).toLocaleString("id-ID")}`;
}

function parseMoney(value: string) {
  const digits = digitsOnly(value);
  return digits ? Number(digits) : 0;
}

function parseQuantity(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function nextKey(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function MoneyField({
  id,
  label,
  onChange,
  required = false,
  value,
}: {
  id: string;
  label: string;
  onChange: (value: number) => void;
  required?: boolean;
  value: number;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        className="input"
        id={id}
        inputMode="numeric"
        onChange={(event) => onChange(parseMoney(event.currentTarget.value))}
        placeholder="Rp 0"
        required={required}
        type="text"
        value={formatRupiahInput(String(value))}
      />
    </div>
  );
}

function MoneyInlineInput({
  ariaLabel,
  onChange,
  value,
}: {
  ariaLabel: string;
  onChange: (value: number) => void;
  value: number;
}) {
  return (
    <input
      aria-label={ariaLabel}
      className="input quotation-table-money"
      inputMode="numeric"
      onChange={(event) => onChange(parseMoney(event.currentTarget.value))}
      placeholder="Rp 0"
      type="text"
      value={formatRupiahInput(String(value))}
    />
  );
}

export function ProjectQuotationWorksheet({
  addCostLine,
  addMaterialLine,
  costLines,
  idPrefix,
  materialLines,
  optionById,
  quotePreview,
  quotationNotes,
  readonlyCostLines,
  readonlyMaterialLines,
  rentMultiplier,
  sellMultiplier,
  setCostLines,
  setMaterialLines,
  setQuoteFinalAmount,
  setQuotationNotes,
  setRentMultiplier,
  setSellMultiplier,
  setTargetMarginPercent,
  stockOptions,
  targetMarginPercent,
}: ProjectQuotationWorksheetProps) {
  return (
    <div
      className="quotation-mode-card quotation-mode-card-active"
      id={`${idPrefix}-quotation-section`}
    >
      <div className="section-heading">
        <h2>Berdasarkan quotation</h2>
        <span className="status status-info">Isi bahan dan jasa sendiri</span>
      </div>
      <div className="finance-stack quotation-summary-grid">
        <div className="finance-tile finance-tile-blue">
          <p>HPP quotation</p>
          <strong>{formatRupiah(quotePreview.estimatedCostAmount)}</strong>
        </div>
        <div className="finance-tile finance-tile-green">
          <p>Saran rent</p>
          <strong>{formatRupiah(quotePreview.rentSuggestion)}</strong>
          <button
            className="button-secondary compact-button"
            onClick={() => setQuoteFinalAmount(quotePreview.rentSuggestion)}
            type="button"
          >
            Gunakan
          </button>
        </div>
        <div className="finance-tile finance-tile-green">
          <p>Saran sell</p>
          <strong>{formatRupiah(quotePreview.sellSuggestion)}</strong>
          <button
            className="button-secondary compact-button"
            onClick={() => setQuoteFinalAmount(quotePreview.sellSuggestion)}
            type="button"
          >
            Gunakan
          </button>
        </div>
        <div className="finance-tile finance-tile-red">
          <p>Target margin</p>
          <strong>{formatRupiah(quotePreview.targetMarginPrice)}</strong>
          <button
            className="button-secondary compact-button"
            onClick={() => setQuoteFinalAmount(quotePreview.targetMarginPrice)}
            type="button"
          >
            Gunakan
          </button>
        </div>
      </div>

      <div className="form-grid">
        <div className="field">
          <label htmlFor={`${idPrefix}-rent-multiplier`}>Multiplier rent</label>
          <input
            className="input"
            id={`${idPrefix}-rent-multiplier`}
            min="0"
            onChange={(event) =>
              setRentMultiplier(Number(event.currentTarget.value) || 0)
            }
            required
            step="0.1"
            type="number"
            value={rentMultiplier}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-sell-multiplier`}>Multiplier sell</label>
          <input
            className="input"
            id={`${idPrefix}-sell-multiplier`}
            min="0"
            onChange={(event) =>
              setSellMultiplier(Number(event.currentTarget.value) || 0)
            }
            required
            step="0.1"
            type="number"
            value={sellMultiplier}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-target-margin`}>Target margin %</label>
          <input
            className="input"
            id={`${idPrefix}-target-margin`}
            max="99"
            min="0"
            onChange={(event) =>
              setTargetMarginPercent(Number(event.currentTarget.value) || 0)
            }
            required
            step="0.1"
            type="number"
            value={targetMarginPercent}
          />
        </div>
        <MoneyField
          id={`${idPrefix}-quote-final`}
          label="Harga deal final"
          onChange={setQuoteFinalAmount}
          required
          value={quotePreview.quotedAmount}
        />
      </div>

      <div className="quotation-lines">
        <div className="section-heading">
          <h2>Rincian quotation</h2>
          <div className="button-row">
            <button
              className="button-secondary compact-button"
              onClick={addMaterialLine}
              type="button"
            >
              Tambah Bahan
            </button>
            <button
              className="button-secondary compact-button"
              onClick={addCostLine}
              type="button"
            >
              Tambah Jasa
            </button>
          </div>
        </div>
        {stockOptions.length === 0 ? (
          <p className="muted">
            Belum ada stock SKU. Bahan tetap bisa diisi manual untuk kebutuhan
            khusus proyek ini.
          </p>
        ) : null}
        <div className="quotation-table-shell">
          <table className="quotation-table">
            <thead>
              <tr>
                <th>Tipe</th>
                <th>Item</th>
                <th>Qty</th>
                <th>Satuan</th>
                <th>Harga</th>
                <th>Total</th>
                <th>Catatan</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {readonlyMaterialLines.map((line, index) => (
                <tr className="quotation-readonly-row" key={`saved-material-${index}`}>
                  <td>
                    <span className="status status-info">Bahan</span>
                  </td>
                  <td>
                    <strong>{line.label}</strong>
                    <p className="muted">Tercatat</p>
                  </td>
                  <td>{line.usedQuantity}</td>
                  <td>{materialUnitLabels[line.unit]}</td>
                  <td>{formatRupiah(line.unitCostSnapshot)}</td>
                  <td>
                    <strong>{formatRupiah(line.lineCost)}</strong>
                  </td>
                  <td>{line.description || "-"}</td>
                  <td>-</td>
                </tr>
              ))}
              {readonlyCostLines.map((line, index) => (
                <tr className="quotation-readonly-row" key={`saved-cost-${index}`}>
                  <td>
                    <span className="status status-warning">Jasa</span>
                  </td>
                  <td>
                    <strong>{line.label}</strong>
                    <p className="muted">
                      Tercatat / {expenseCategoryLabels[line.category]}
                      {line.paidTo ? ` / ${line.paidTo}` : ""}
                    </p>
                  </td>
                  <td>1</td>
                  <td>-</td>
                  <td>{formatRupiah(line.amount)}</td>
                  <td>
                    <strong>{formatRupiah(line.amount)}</strong>
                  </td>
                  <td>-</td>
                  <td>-</td>
                </tr>
              ))}
              {materialLines.map((line, index) => {
                const option =
                  line.source === "stock"
                    ? optionById.get(line.materialItemId)
                    : undefined;
                const usedQuantity = parseQuantity(line.usedQuantity);
                const unitCost =
                  line.source === "manual"
                    ? parseMoney(line.manualUnitCost)
                    : option?.averageUnitCost ?? 0;
                const lineCost = Math.round(unitCost * usedQuantity);

                return (
                  <tr key={line.key}>
                    <td>
                      <span className="status status-info">Bahan</span>
                    </td>
                    <td>
                      <select
                        aria-label={`Sumber bahan ${index + 1}`}
                        className="select quotation-table-select"
                        onChange={(event) => {
                          const selectedValue = event.currentTarget.value;
                          const selectedOption = optionById.get(selectedValue);
                          setMaterialLines((lines) =>
                            lines.map((item) =>
                              item.key === line.key
                                ? selectedValue === "manual"
                                  ? { ...item, source: "manual" }
                                  : {
                                      ...item,
                                      manualUnit:
                                        selectedOption?.unit ?? item.manualUnit,
                                      materialItemId: selectedValue,
                                      source: "stock",
                                    }
                                : item,
                            ),
                          );
                        }}
                        required
                        value={
                          line.source === "manual"
                            ? "manual"
                            : line.materialItemId
                        }
                      >
                        <option value="manual">Input manual</option>
                        {stockOptions.map((stockOption) => (
                          <option
                            key={stockOption.materialItemId}
                            value={stockOption.materialItemId}
                          >
                            {formatMaterialSku(stockOption)}
                          </option>
                        ))}
                      </select>
                      {option ? (
                        <p className="muted">
                          Stock {option.availableQuantity}{" "}
                          {materialUnitLabels[option.unit]}
                        </p>
                      ) : null}
                      {line.source === "manual" ? (
                        <input
                          aria-label={`Nama bahan manual ${index + 1}`}
                          className="input quotation-table-note"
                          onChange={(event) => {
                            const manualMaterialName =
                              event.currentTarget.value;
                            setMaterialLines((lines) =>
                              lines.map((item) =>
                                item.key === line.key
                                  ? { ...item, manualMaterialName }
                                  : item,
                              ),
                            );
                          }}
                          placeholder="Nama bahan"
                          required
                          value={line.manualMaterialName}
                        />
                      ) : null}
                    </td>
                    <td>
                      <input
                        aria-label={`Qty bahan ${index + 1}`}
                        className="input quotation-table-number"
                        min="0.001"
                        onChange={(event) => {
                          const usedQuantityValue = event.currentTarget.value;
                          setMaterialLines((lines) =>
                            lines.map((item) =>
                              item.key === line.key
                                ? { ...item, usedQuantity: usedQuantityValue }
                                : item,
                            ),
                          );
                        }}
                        required
                        step="0.001"
                        type="number"
                        value={line.usedQuantity}
                      />
                    </td>
                    <td>
                      {line.source === "manual" ? (
                        <select
                          aria-label={`Satuan bahan manual ${index + 1}`}
                          className="select quotation-table-select"
                          onChange={(event) => {
                            const manualUnit = event.currentTarget
                              .value as MaterialUnit;
                            setMaterialLines((lines) =>
                              lines.map((item) =>
                                item.key === line.key
                                  ? { ...item, manualUnit }
                                  : item,
                              ),
                            );
                          }}
                          value={line.manualUnit}
                        >
                          {materialUnits.map((unit) => (
                            <option key={unit} value={unit}>
                              {materialUnitLabels[unit]}
                            </option>
                          ))}
                        </select>
                      ) : option ? (
                        materialUnitLabels[option.unit]
                      ) : (
                        "-"
                      )}
                    </td>
                    <td>
                      {line.source === "manual" ? (
                        <MoneyInlineInput
                          ariaLabel={`Harga bahan manual ${index + 1}`}
                          onChange={(amount) =>
                            setMaterialLines((lines) =>
                              lines.map((item) =>
                                item.key === line.key
                                  ? {
                                      ...item,
                                      manualUnitCost: String(amount),
                                    }
                                  : item,
                              ),
                            )
                          }
                          value={parseMoney(line.manualUnitCost)}
                        />
                      ) : (
                        formatRupiah(option?.averageUnitCost ?? 0)
                      )}
                    </td>
                    <td>
                      <strong>{formatRupiah(lineCost)}</strong>
                    </td>
                    <td>
                      <input
                        aria-label={`Catatan bahan ${index + 1}`}
                        className="input quotation-table-note"
                        onChange={(event) => {
                          const description = event.currentTarget.value;
                          setMaterialLines((lines) =>
                            lines.map((item) =>
                              item.key === line.key
                                ? { ...item, description }
                                : item,
                            ),
                          );
                        }}
                        value={line.description}
                      />
                    </td>
                    <td>
                      <button
                        className="button-secondary compact-button"
                        onClick={() =>
                          setMaterialLines((lines) =>
                            lines.filter((item) => item.key !== line.key),
                          )
                        }
                        type="button"
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                );
              })}
              {costLines.map((line, index) => (
                <tr key={line.key}>
                  <td>
                    <span className="status status-warning">Jasa</span>
                  </td>
                  <td>
                    <select
                      aria-label={`Jasa ${index + 1}`}
                      className="select quotation-table-select"
                      onChange={(event) => {
                        const label = event.currentTarget.value;
                        setCostLines((lines) =>
                          lines.map((item) =>
                            item.key === line.key ? { ...item, label } : item,
                          ),
                        );
                      }}
                      required
                      value={line.label}
                    >
                      {defaultCostLineLabels.map((label) => (
                        <option key={label} value={label}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={`Kategori jasa ${index + 1}`}
                      className="select quotation-table-select quotation-table-subselect"
                      onChange={(event) => {
                        const category = event.currentTarget
                          .value as ExpenseCategory;
                        setCostLines((lines) =>
                          lines.map((item) =>
                            item.key === line.key
                              ? { ...item, category }
                              : item,
                          ),
                        );
                      }}
                      required
                      value={line.category}
                    >
                      {expenseCategories.map((category) => (
                        <option key={category} value={category}>
                          {expenseCategoryLabels[category]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>1</td>
                  <td>-</td>
                  <td>
                    <MoneyInlineInput
                      ariaLabel={`Nominal jasa ${index + 1}`}
                      onChange={(amount) =>
                        setCostLines((lines) =>
                          lines.map((item) =>
                            item.key === line.key
                              ? { ...item, amount: String(amount) }
                              : item,
                          ),
                        )
                      }
                      value={parseMoney(line.amount)}
                    />
                  </td>
                  <td>
                    <strong>{formatRupiah(parseMoney(line.amount))}</strong>
                  </td>
                  <td>
                    <input
                      aria-label={`Catatan jasa ${index + 1}`}
                      className="input quotation-table-note"
                      onChange={(event) => {
                        const notes = event.currentTarget.value;
                        setCostLines((lines) =>
                          lines.map((item) =>
                            item.key === line.key ? { ...item, notes } : item,
                          ),
                        );
                      }}
                      value={line.notes}
                    />
                  </td>
                  <td>
                    <button
                      className="button-secondary compact-button"
                      onClick={() =>
                        setCostLines((lines) =>
                          lines.filter((item) => item.key !== line.key),
                        )
                      }
                      type="button"
                    >
                      Hapus
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {readonlyMaterialLines.length +
            readonlyCostLines.length +
            materialLines.length +
            costLines.length ===
          0 ? (
            <p className="muted quotation-table-empty">
              Tambahkan bahan atau jasa untuk mulai menghitung HPP quotation.
            </p>
          ) : null}
        </div>
      </div>

      <div className="field">
        <label htmlFor={`${idPrefix}-quotation-notes`}>Catatan quotation</label>
        <textarea
          className="textarea"
          id={`${idPrefix}-quotation-notes`}
          onChange={(event) => setQuotationNotes(event.currentTarget.value)}
          value={quotationNotes}
        />
      </div>
    </div>
  );
}

export function ProjectQuotationEstimator({
  defaultEstimatedCostAmount = 0,
  defaultQuotedAmount = 0,
  idPrefix,
  initialCostLines = [],
  initialCosting,
  initialMaterialLines = [],
  initialMode = "manual",
  readonlyCostLines = [],
  readonlyMaterialLines = [],
  stockOptions,
  draftKey,
}: ProjectQuotationEstimatorProps) {
  const { draft, setDraft } = useSessionDraft(draftKey ?? "quotation:no-draft");
  const savedFields = draftKey ? draft?.fields : undefined;
  const savedPayload = (() => {
    if (!savedFields?.quotationPayload) return null;
    try { return JSON.parse(savedFields.quotationPayload) as Record<string, unknown>; }
    catch { return null; }
  })();
  const savedCostLines = Array.isArray(savedPayload?.costLines) ? savedPayload.costLines as Array<Record<string, unknown>> : [];
  const savedMaterialLines = Array.isArray(savedPayload?.materialLines) ? savedPayload.materialLines as Array<Record<string, unknown>> : [];
  const [mode, setMode] = useState<EstimationMode>((savedFields?.estimationMode === "quotation" || savedFields?.estimationMode === "manual") ? savedFields.estimationMode : initialMode);
  const [manualQuotedAmount, setManualQuotedAmount] = useState(
    Number(savedFields?.manualQuotedAmountDraft ?? defaultQuotedAmount),
  );
  const [manualEstimatedCostAmount, setManualEstimatedCostAmount] = useState(
    Number(savedFields?.manualEstimatedCostAmountDraft ?? defaultEstimatedCostAmount),
  );
  const [quoteFinalAmount, setQuoteFinalAmount] = useState(Number(savedPayload?.finalQuotedAmount ?? defaultQuotedAmount));
  const [rentMultiplier, setRentMultiplier] = useState(
    Number(savedPayload?.rentMultiplier ?? initialCosting?.rentMultiplier ?? 2),
  );
  const [sellMultiplier, setSellMultiplier] = useState(
    Number(savedPayload?.sellMultiplier ?? initialCosting?.sellMultiplier ?? 3),
  );
  const [targetMarginPercent, setTargetMarginPercent] = useState(
    Number(savedPayload?.targetMarginPercent ?? initialCosting?.targetMarginPercent ?? 50),
  );
  const [quotationNotes, setQuotationNotes] = useState(
    String(savedPayload?.notes ?? initialCosting?.notes ?? ""),
  );
  const [materialLines, setMaterialLines] = useState<DraftMaterialLineState[]>(
    () =>
      (savedMaterialLines.length ? savedMaterialLines : initialMaterialLines).map((line, index) => {
        const source =
          (line.source as MaterialLineSource | undefined) ?? (line.materialItemId ? "stock" : "manual");

        return {
          description: String(line.description ?? ""),
          key: `initial-material-${index}`,
          manualMaterialName: String(line.manualMaterialName ?? ""),
          manualUnit: (line.unit as MaterialUnit | undefined) ?? "meter",
          manualUnitCost: String(line.unitCostSnapshot ?? 0),
          materialItemId: String(line.materialItemId ?? ""),
          source,
          usedQuantity: String(line.usedQuantity),
        };
      }),
  );
  const [costLines, setCostLines] = useState<DraftCostLineState[]>(() =>
    (savedCostLines.length ? savedCostLines : initialCostLines).map((line, index) => ({
      amount: String(line.amount),
      category: line.category as ExpenseCategory,
      key: `initial-cost-${index}`,
      label: String(line.label ?? ""),
      notes: String(line.notes ?? ""),
      paidTo: String(line.paidTo ?? ""),
    })),
  );

  const optionById = useMemo(
    () => new Map(stockOptions.map((option) => [option.materialItemId, option])),
    [stockOptions],
  );

  const draftMaterialCosts = materialLines.map((line) => {
    const option =
      line.source === "stock" ? optionById.get(line.materialItemId) : undefined;
    const usedQuantity = parseQuantity(line.usedQuantity);
    const unitCost =
      line.source === "manual"
        ? parseMoney(line.manualUnitCost)
        : option?.averageUnitCost ?? 0;

    return {
      lineCost: Math.round(unitCost * usedQuantity),
    };
  });
  const draftCostAmounts = costLines.map((line) => ({
    amount: parseMoney(line.amount),
  }));
  const readonlyMaterialCosts = readonlyMaterialLines.map((line) => ({
    lineCost: line.lineCost,
  }));
  const readonlyCostAmounts = readonlyCostLines.map((line) => ({
    amount: line.amount,
  }));
  const previewCostLines = [...readonlyCostAmounts, ...draftCostAmounts];
  const previewMaterialLines = [...readonlyMaterialCosts, ...draftMaterialCosts];
  const quotePreview =
    previewCostLines.length + previewMaterialLines.length > 0
      ? calculateQuotationProjectAmounts({
          costLines: previewCostLines,
          finalQuotedAmount: quoteFinalAmount,
          materialLines: previewMaterialLines,
          rentMultiplier,
          sellMultiplier,
          targetMarginPercent,
        })
      : {
          estimatedCostAmount: 0,
          quotedAmount: quoteFinalAmount,
          rentSuggestion: 0,
          sellSuggestion: 0,
          targetMarginPrice: 0,
        };
  const quotedAmount =
    mode === "quotation" ? quoteFinalAmount : manualQuotedAmount;
  const estimatedCostAmount =
    mode === "quotation"
      ? quotePreview.estimatedCostAmount
      : manualEstimatedCostAmount;
  const quotationPayload = {
    costLines: costLines.map((line) => ({
      amount: parseMoney(line.amount),
      category: line.category,
      label: line.label,
      notes: line.notes,
      paidTo: line.paidTo,
    })),
    finalQuotedAmount: quoteFinalAmount,
    materialLines: materialLines.map((line) => ({
      description: line.description,
      manualMaterialName: line.manualMaterialName,
      materialItemId: line.materialItemId,
      source: line.source,
      unit: line.manualUnit,
      unitCostSnapshot: parseMoney(line.manualUnitCost),
      usedQuantity: parseQuantity(line.usedQuantity),
    })),
    notes: quotationNotes,
    rentMultiplier,
    sellMultiplier,
    targetMarginPercent,
  };

  const serializedQuotationPayload = JSON.stringify(quotationPayload);
  useEffect(() => {
    if (!draftKey || !draft || draft.pending || draft.completed) return;
    const fields: Record<string, string> = {
      ...draft.fields,
      estimatedCostAmount: String(estimatedCostAmount),
      estimationMode: mode,
      manualEstimatedCostAmountDraft: String(manualEstimatedCostAmount),
      manualQuotedAmountDraft: String(manualQuotedAmount),
      quotationPayload: serializedQuotationPayload,
      quotedAmount: String(quotedAmount),
    };
    if (Object.keys(fields).every((key) => fields[key] === draft.fields[key])) return;
    setDraft({ ...draft, fields });
  }, [draft, draftKey, estimatedCostAmount, manualEstimatedCostAmount, manualQuotedAmount, mode, quotedAmount, serializedQuotationPayload, setDraft]);

  function addMaterialLine() {
    const material = stockOptions[0];

    setMode("quotation");
    setMaterialLines((lines) => [
      ...lines,
      {
        description: "",
        key: nextKey("material"),
        manualMaterialName: "",
        manualUnit: material?.unit ?? "meter",
        manualUnitCost: "0",
        materialItemId: material?.materialItemId ?? "",
        source: material ? "stock" : "manual",
        usedQuantity: "1",
      },
    ]);
  }

  function addCostLine() {
    setMode("quotation");
    setCostLines((lines) => [
      ...lines,
      {
        amount: "0",
        category: "worker",
        key: nextKey("cost"),
        label: defaultCostLineLabels[0],
        notes: "",
        paidTo: "",
      },
    ]);
  }

  return (
    <section className="quotation-estimator field-full">
      <input name="estimatedCostAmount" type="hidden" value={estimatedCostAmount} />
      <input name="manualEstimatedCostAmountDraft" type="hidden" value={manualEstimatedCostAmount} />
      <input name="manualQuotedAmountDraft" type="hidden" value={manualQuotedAmount} />
      <input name="estimationMode" type="hidden" value={mode} />
      <input name="quotationPayload" type="hidden" value={JSON.stringify(quotationPayload)} />
      <input name="quotedAmount" type="hidden" value={quotedAmount} />

      <div className="field field-full">
        <label>Cara estimasi biaya</label>
        <div
          aria-label="Cara estimasi biaya"
          className="estimation-choice-row"
          role="group"
        >
          <button
            className={`estimation-choice-button ${
              mode === "manual" ? "estimation-choice-active" : ""
            }`}
            onClick={() => setMode("manual")}
            type="button"
          >
            Input manual
          </button>
          <button
            className={`estimation-choice-button ${
              mode === "quotation" ? "estimation-choice-active" : ""
            }`}
            onClick={() => setMode("quotation")}
            type="button"
          >
            Berdasarkan quotation
          </button>
        </div>
      </div>

      {mode === "manual" ? (
        <div className="quotation-mode-card quotation-mode-card-active">
          <div className="section-heading">
            <h2>Input manual</h2>
            <span className="status status-warning">Harga dan biaya langsung</span>
          </div>
          <div className="form-grid">
            <MoneyField
              id={`${idPrefix}-manual-quoted`}
              label="Harga deal"
              onChange={setManualQuotedAmount}
              required
              value={manualQuotedAmount}
            />
            <MoneyField
              id={`${idPrefix}-manual-estimated`}
              label="Estimasi biaya"
              onChange={setManualEstimatedCostAmount}
              required
              value={manualEstimatedCostAmount}
            />
          </div>
        </div>
      ) : (
        <ProjectQuotationWorksheet
          addCostLine={addCostLine}
          addMaterialLine={addMaterialLine}
          costLines={costLines}
          idPrefix={idPrefix}
          materialLines={materialLines}
          optionById={optionById}
          quotePreview={quotePreview}
          quotationNotes={quotationNotes}
          readonlyCostLines={readonlyCostLines}
          readonlyMaterialLines={readonlyMaterialLines}
          rentMultiplier={rentMultiplier}
          sellMultiplier={sellMultiplier}
          setCostLines={setCostLines}
          setMaterialLines={setMaterialLines}
          setQuoteFinalAmount={setQuoteFinalAmount}
          setQuotationNotes={setQuotationNotes}
          setRentMultiplier={setRentMultiplier}
          setSellMultiplier={setSellMultiplier}
          setTargetMarginPercent={setTargetMarginPercent}
          stockOptions={stockOptions}
          targetMarginPercent={targetMarginPercent}
        />
      )}
    </section>
  );
}
