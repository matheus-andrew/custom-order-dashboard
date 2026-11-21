import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPaymentAction, updatePaymentAction } from "./actions";
import { createExpenseAction, updateExpenseAction } from "../expenses/actions";
import { createClient } from "@/lib/neon/server";
import { requireCurrentBusiness } from "@/lib/business-context";
import { isFinanciallyTrackedProject } from "@/lib/financial-project";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/neon/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/business-context", () => ({ requireCurrentBusiness: vi.fn() }));
vi.mock("@/lib/financial-project", () => ({ isFinanciallyTrackedProject: vi.fn() }));

const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;
const projectId = "955ca238-0db9-4715-a1b8-6801c3f4653a";
const id = "28e086a3-4f9f-4b52-a3a7-c900929ab7eb";
const makeForm = (values: Record<string, string | undefined>) => { const data = new FormData(); for (const [key, value] of Object.entries(values)) if (value !== undefined) data.set(key, value); return data; };

describe.each([
  { table: "payments", action: updatePaymentAction, fields: { paymentId: id, paymentType: "deposit", paidAt: "2026-11-21", paymentMethod: "cash" } },
  { table: "expenses", action: updateExpenseAction, fields: { expenseId: id, category: "materials", spentAt: "2026-11-21", paidTo: "supplier" } },
])("$table edits", ({ action, fields }) => {
  let row: Record<string, unknown>;
  beforeEach(() => {
    vi.clearAllMocks();
    row = { id, business_id: business.id, project_id: projectId, xmin: "1", amount: 1000 };
    const from = () => {
      const filters = new Map<string, unknown>(); let changes: Record<string, unknown> | null = null;
      const query = {
        select: () => query,
        eq: (key: string, value: unknown) => { filters.set(key, value); return query; },
        update: (value: Record<string, unknown>) => { changes = value; return query; },
        maybeSingle: async () => {
          if (![...filters].every(([key, value]) => row[key] === value)) return { data: null, error: null };
          if (changes) Object.assign(row, changes, { xmin: "2" });
          return { data: { ...row }, error: null };
        },
      }; return query;
    };
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    vi.mocked(isFinanciallyTrackedProject).mockResolvedValue(true);
    vi.mocked(createClient).mockResolvedValue({ from } as unknown as Awaited<ReturnType<typeof createClient>>);
  });

  it("rejects a stale change without overwriting confirmed money", async () => {
    const first = makeForm({ ...fields, projectId, version: "1", amount: "2000", notes: "first" });
    const stale = makeForm({ ...fields, projectId, version: "1", amount: "3000", notes: "stale" });
    expect(await action(first)).toMatchObject({ ok: true, version: "2" });
    expect(await action(stale)).toMatchObject({ ok: false, conflict: true, current: { amount: 2000, xmin: "2" } });
    expect(row.amount).toBe(2000);
  });

  it("does not disclose a transaction from a different business", async () => {
    row.business_id = "business-b";
    const result = await action(makeForm({ ...fields, projectId, version: "1", amount: "2000", notes: "" }));
    expect(result).toMatchObject({ ok: false, conflict: true });
    expect(result.current).toBeUndefined();
    expect(row.amount).toBe(1000);
  });
});

describe.each([
  { table: "payments", action: createPaymentAction, fields: { paymentType: "deposit", paidAt: "2026-11-21", paymentMethod: "cash" } },
  { table: "expenses", action: createExpenseAction, fields: { category: "materials", spentAt: "2026-11-21", paidTo: "supplier" } },
])("$table creation", ({ table, action, fields }) => {
  let rows: Record<string, unknown>[];
  beforeEach(() => {
    vi.clearAllMocks(); rows = [];
    const from = () => {
      const filters = new Map<string, unknown>();
      const query = {
        select: () => query,
        eq: (key: string, value: unknown) => { filters.set(key, value); return query; },
        maybeSingle: async () => ({ data: rows.find((row) => [...filters].every(([key, value]) => row[key] === value)) ?? null, error: null }),
        insert: async (row: Record<string, unknown>) => {
          if (rows.some((item) => item.id === row.id)) return { error: { message: "duplicate" } };
          rows.push({ ...row }); return { error: null };
        },
      }; return query;
    };
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    vi.mocked(isFinanciallyTrackedProject).mockResolvedValue(true);
    vi.mocked(createClient).mockResolvedValue({ from } as unknown as Awaited<ReturnType<typeof createClient>>);
  });

  it("retries the same transaction safely and rejects changed details", async () => {
    const draft = makeForm({ ...fields, requestId: id, projectId, amount: "2000", notes: "test" });
    expect(await action(draft)).toMatchObject({ ok: true });
    expect(await action(draft)).toMatchObject({ ok: true });
    draft.set("amount", "3000");
    expect(await action(draft)).toMatchObject({ ok: false });
    expect(rows).toHaveLength(1);
    expect(rows[0].amount).toBe(2000);
  });

  it("does not treat another business's transaction as a successful retry", async () => {
    rows.push({ id, business_id: "business-b" });
    const draft = makeForm({ ...fields, requestId: id, projectId, amount: "2000", notes: "test" });
    expect(await action(draft)).toMatchObject({ ok: false });
  });

  it("does not return an external redirect or accept a missing amount", async () => {
    const draft = makeForm({ ...fields, requestId: id, projectId, amount: "2000", notes: "test", returnTo: "/\\outside.example" });
    expect(await action(draft)).toMatchObject({ ok: true, redirectTo: `/${table}` });
    draft.set("requestId", "a7c5465a-8536-4c7a-9639-658683456c3b");
    draft.set("amount", "");
    expect(await action(draft)).toMatchObject({ ok: false });
    expect(rows).toHaveLength(1);
  });
});
