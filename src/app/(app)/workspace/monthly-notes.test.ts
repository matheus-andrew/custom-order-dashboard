import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveMonthlyPlanningNotes } from "./actions";
import { getCurrentBusinessAccess } from "@/lib/business-context";
import type { createClient } from "@/lib/neon/server";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/business-context", () => ({ getCurrentBusinessAccess: vi.fn() }));
vi.mock("@/lib/neon/server", () => ({ createClient: vi.fn(), getLedgerAccess: vi.fn() }));
vi.mock("@/lib/neon/database", () => ({ withProfileTransaction: vi.fn() }));

const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;
type Row = { id: string; business_id: string; month: string; focus: string; notes: string; updated_at: string };

function makeForm(values: Record<string, string>) {
  const form = new FormData();
  for (const [name, value] of Object.entries(values)) form.set(name, value);
  return form;
}

function fixture() {
  const rows: Row[] = [];
  let revision = 0;
  const ledger = {
    from: () => {
      const filters = new Map<string, unknown>();
      let operation: "select" | "update" | "insert" = "select";
      let changes: Record<string, unknown> = {};
      const matching = () => rows.filter((row) => [...filters].every(([key, value]) => row[key as keyof Row] === value));
      const query = {
        select: () => query,
        eq: (key: string, value: unknown) => { filters.set(key, value); return query; },
        update: (value: Record<string, unknown>) => { operation = "update"; changes = value; return query; },
        insert: (value: Record<string, unknown>) => { operation = "insert"; changes = value; return query; },
        maybeSingle: async () => {
          if (operation === "insert") {
            if (rows.some((row) => row.business_id === changes.business_id && row.month === changes.month)) {
              return { data: null, error: { message: "duplicate business month" } };
            }
            const row = { ...changes, id: `note-${rows.length + 1}`, updated_at: `revision-${++revision}` } as Row;
            rows.push(row);
            return { data: { ...row }, error: null };
          }
          const row = matching()[0];
          if (!row) return { data: null, error: null };
          if (operation === "update") Object.assign(row, changes, { updated_at: `revision-${++revision}` });
          return { data: { ...row }, error: null };
        },
      };
      return query;
    },
  };
  return { ledger, rows };
}

describe("monthly planning notes optimistic locking", () => {
  let data: ReturnType<typeof fixture>;

  beforeEach(() => {
    vi.clearAllMocks();
    data = fixture();
    vi.mocked(getCurrentBusinessAccess).mockResolvedValue({ business, ledger: data.ledger as unknown as Awaited<ReturnType<typeof createClient>> });
  });

  it("creates the first note and returns its database version", async () => {
    const result = await saveMonthlyPlanningNotes(makeForm({ month: "2026-11", focus: "Fitting", notes: "Prepare samples", updatedAt: "" }));
    expect(result).toEqual({ notes: { focus: "Fitting", notes: "Prepare samples", updatedAt: "revision-1" } });
    expect(data.rows).toHaveLength(1);
  });

  it("rejects a stale edit and returns the current server values", async () => {
    data.rows.push({ id: "note-1", business_id: business.id, month: "2026-11-01", focus: "First", notes: "Confirmed", updated_at: "revision-2" });
    const result = await saveMonthlyPlanningNotes(makeForm({ month: "2026-11", focus: "Stale draft", notes: "Keep this input", updatedAt: "revision-1" }));
    expect(result).toMatchObject({ conflict: true, status: 409, current: { focus: "First", notes: "Confirmed", updatedAt: "revision-2" } });
    expect(data.rows[0]).toMatchObject({ focus: "First", notes: "Confirmed", updated_at: "revision-2" });
  });

  it("accepts an identical retry after the first save already committed", async () => {
    data.rows.push({ id: "note-1", business_id: business.id, month: "2026-11-01", focus: "Same", notes: "Same notes", updated_at: "revision-2" });
    const result = await saveMonthlyPlanningNotes(makeForm({ month: "2026-11", focus: "Same", notes: "Same notes", updatedAt: "revision-1" }));
    expect(result).toEqual({ notes: { focus: "Same", notes: "Same notes", updatedAt: "revision-2" } });
    expect(data.rows).toHaveLength(1);
  });
});
