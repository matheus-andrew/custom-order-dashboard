import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMaterialItemAction, createStockPurchaseOnceAction } from "./actions";
import { createClient } from "@/lib/neon/server";
import { requireCurrentBusiness } from "@/lib/business-context";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/neon/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/business-context", () => ({ requireCurrentBusiness: vi.fn(), requireOwner: vi.fn() }));

const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;
const id = "28e086a3-4f9f-4b52-a3a7-c900929ab7eb";

describe("SKU creation", () => {
  let rows: Record<string, unknown>[];
  beforeEach(() => {
    rows = [];
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    const ledger = { from: () => {
      const filters = new Map<string, unknown>();
      const query = {
        insert: async (record: Record<string, unknown>) => {
          if (rows.some((row) => row.id === record.id)) return { error: { message: "duplicate" } };
          rows.push(record); return { error: null };
        },
        select: () => query,
        eq: (key: string, value: unknown) => { filters.set(key, value); return query; },
        maybeSingle: async () => ({ data: rows.find((row) => [...filters].every(([key, value]) => row[key] === value)) ?? null, error: null }),
      };
      return query;
    } } as unknown as Awaited<ReturnType<typeof createClient>>;
    vi.mocked(createClient).mockResolvedValue(ledger);
  });

  it("deduplicates identical retries and rejects changed contents", async () => {
    const data = new FormData();
    for (const [key, value] of Object.entries({ requestId: id, name: "Lace", color: "Ivory", skuCode: "A1", widthCm: "150", primaryUnit: "meter" })) data.set(key, value);
    expect(await createMaterialItemAction(data)).toMatchObject({ ok: true });
    expect(await createMaterialItemAction(data)).toMatchObject({ ok: true });
    data.set("color", "Blue");
    expect(await createMaterialItemAction(data)).toMatchObject({ ok: false });
    expect(rows).toHaveLength(1);
  });

  it("does not treat another business's SKU as a successful retry", async () => {
    rows.push({ id, business_id: "other" });
    const data = new FormData();
    for (const [key, value] of Object.entries({ requestId: id, name: "Lace", color: "Ivory", skuCode: "A1", widthCm: "150", primaryUnit: "meter" })) data.set(key, value);
    expect(await createMaterialItemAction(data)).toMatchObject({ ok: false });
  });
});

describe("stock purchase creation", () => {
  function scopedLedger(rpc: ReturnType<typeof vi.fn>, exists = true) {
    const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: exists ? { id } : null, error: null }) };
    return { rpc, from: () => query } as unknown as Awaited<ReturnType<typeof createClient>>;
  }

  it("uses the stable request ID and waits for the transactional server result", async () => {
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    const rpc = vi.fn().mockResolvedValue({ data: "purchase-id", error: null });
    vi.mocked(createClient).mockResolvedValue(scopedLedger(rpc));
    const data = new FormData();
    for (const [key, value] of Object.entries({ requestId: id, materialItemId: id, purchasedQuantity: "2", totalCost: "1000", purchasedAt: "2026-11-21" })) data.set(key, value);
    expect(await createStockPurchaseOnceAction(data)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("record_material_stock_purchase_once", expect.objectContaining({ target_request_id: id, target_purchased_quantity: 2, target_total_cost: 1000 }));
  });

  it("retains an uncertain outcome instead of reporting a confirmed purchase", async () => {
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "connection lost" } });
    vi.mocked(createClient).mockResolvedValue(scopedLedger(rpc));
    const data = new FormData();
    for (const [key, value] of Object.entries({ requestId: id, materialItemId: id, purchasedQuantity: "2", totalCost: "1000", purchasedAt: "2026-11-21" })) data.set(key, value);
    expect(await createStockPurchaseOnceAction(data)).toMatchObject({ ok: false });
  });

  it("rejects a SKU outside the currently selected business", async () => {
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    const rpc = vi.fn();
    vi.mocked(createClient).mockResolvedValue(scopedLedger(rpc, false));
    const data = new FormData();
    for (const [key, value] of Object.entries({ requestId: id, materialItemId: id, purchasedQuantity: "2", totalCost: "1000", purchasedAt: "2026-11-21" })) data.set(key, value);
    expect(await createStockPurchaseOnceAction(data)).toMatchObject({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
  });
});
