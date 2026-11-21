import { beforeEach, describe, expect, it, vi } from "vitest";
import { updateProjectCostingAction } from "./actions";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(`REDIRECT:${path}`); } }));
vi.mock("@/lib/business-context", () => ({ requireCurrentBusiness: vi.fn(), requireOwner: vi.fn() }));
vi.mock("@/lib/neon/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/financial-project", () => ({ isFinanciallyTrackedProject: vi.fn().mockResolvedValue(true) }));

const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;
const projectId = "955ca238-0db9-4715-a1b8-6801c3f4653a";
const costingId = "28e086a3-4f9f-4b52-a3a7-c900929ab7eb";

function makeForm(updatedAt: string, values: Partial<Record<string, string>> = {}) {
  const form = new FormData();
  for (const [name, value] of Object.entries({
    costingId, projectId, updatedAt, rentMultiplier: "2", sellMultiplier: "3", targetMarginPercent: "50",
    manualRentPrice: "", manualSellPrice: "", notes: "Original", ...values,
  })) form.set(name, value);
  return form;
}

function fixture() {
  const row: Record<string, unknown> = {
    id: costingId, business_id: business.id, archived_at: null, updated_at: "revision-1",
    manual_rent_price: null, manual_sell_price: null, notes: "Original", rent_multiplier: 2,
    sell_multiplier: 3, target_margin_percent: 50,
  };
  const from = () => {
    const filters = new Map<string, unknown>();
    let operation: "select" | "update" = "select";
    let changes: Record<string, unknown> = {};
    const matches = () => [...filters].every(([key, value]) => row[key] === value);
    const query = {
      select: () => query,
      eq: (key: string, value: unknown) => { filters.set(key, value); return query; },
      is: (key: string, value: unknown) => { filters.set(key, value); return query; },
      update: (value: Record<string, unknown>) => { operation = "update"; changes = value; return query; },
      maybeSingle: async () => {
        if (!matches()) return { data: null, error: null };
        if (operation === "update") Object.assign(row, changes, { updated_at: "revision-2" });
        return { data: { ...row }, error: null };
      },
    };
    return query;
  };
  return { from, row };
}

describe("project costing optimistic locking", () => {
  let data: ReturnType<typeof fixture>;

  beforeEach(() => {
    vi.clearAllMocks();
    data = fixture();
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    vi.mocked(createClient).mockResolvedValue({ from: data.from } as unknown as Awaited<ReturnType<typeof createClient>>);
  });

  it("keeps the first quotation and returns the latest data after a stale edit", async () => {
    expect(await updateProjectCostingAction(makeForm("revision-1", { notes: "First editor" }))).toMatchObject({ ok: true, updatedAt: "revision-2" });
    expect(await updateProjectCostingAction(makeForm("revision-1", { notes: "Stale editor" }))).toMatchObject({
      ok: false, conflict: true, current: { notes: "First editor", updated_at: "revision-2" },
    });
    expect(data.row.notes).toBe("First editor");
  });

  it("treats an identical retry as confirmed after an ambiguous response", async () => {
    expect(await updateProjectCostingAction(makeForm("revision-1", { notes: "Same notes" }))).toMatchObject({ ok: true });
    expect(await updateProjectCostingAction(makeForm("revision-1", { notes: "Same notes" }))).toMatchObject({ ok: true, updatedAt: "revision-2" });
    expect(data.row.notes).toBe("Same notes");
  });
});
