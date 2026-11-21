import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/neon/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/calendar/month", () => ({ readCalendarMonth: vi.fn() }));
vi.mock("@/lib/business-context", () => ({ getCurrentBusinessAccess: vi.fn() }));

import { getCurrentBusinessAccess } from "@/lib/business-context";
import { readCalendarMonth } from "@/lib/calendar/month";

const origin = "http://localhost:3000";
const business = { id: "test-business", name: "Test", currency: "IDR", photo: null, userName: null, role: "owner" } as const;
const projectId = "955ca238-0db9-4715-a1b8-6801c3f4653a";
const requestId = "28e086a3-4f9f-4b52-a3a7-c900929ab7eb";

function calendarPost(fields: Record<string, string>, requestOrigin = origin) {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  return POST(new Request(`${origin}/api/calendar`, { method: "POST", headers: { Origin: requestOrigin }, body }));
}

function fixtureLedger() {
  type Row = Record<string, unknown>;
  const tables = new Map<string, Row[]>([
    ["projects", [{ id: projectId, business_id: business.id, atelier_status: "Planning" }]],
  ]);
  let revision = 0;

  const from = (table: string) => {
    const matches = new Map<string, unknown>();
    let operation: "select" | "update" = "select";
    let changes: Row = {};
    function data() {
      return (tables.get(table) ?? []).filter((row) => [...matches].every(([key, value]) => row[key] === value));
    }
    const query = {
      select: () => query,
      eq: (key: string, value: unknown) => { matches.set(key, value); return query; },
      update: (value: Row) => { operation = "update"; changes = value; return query; },
      maybeSingle: async () => {
        const row = data()[0];
        if (!row) return { data: null, error: null };
        if (operation === "update") Object.assign(row, changes, { updated_at: `revision-${++revision}` });
        return { data: { ...row }, error: null };
      },
      then: (resolve: (result: { count: number; error: null }) => unknown) => resolve({ count: data().length, error: null }),
      insert: (row: Row) => {
        const rows = tables.get(table) ?? [];
        const duplicate = row.id && rows.some((existing) => existing.id === row.id);
        const inserted = { ...row, ...(row.id ? {} : { id: `insert-${++revision}` }), updated_at: `revision-${++revision}` };
        if (!duplicate) tables.set(table, [...rows, inserted]);
        const result = duplicate ? { data: null, error: { message: "duplicate" } } : { data: inserted, error: null };
        const insertQuery = {
          select: () => insertQuery,
          single: async () => result,
          maybeSingle: async () => result,
          then: (resolve: (value: typeof result) => unknown) => resolve(result),
        };
        return insertQuery;
      },
    };
    return query;
  };

  const ledger = { from } as unknown as NonNullable<Extract<Awaited<ReturnType<typeof getCurrentBusinessAccess>>, { business: unknown }>["ledger"]>;
  return { ledger, tables };
}

describe("Calendar endpoint", () => {
  let fixture: ReturnType<typeof fixtureLedger>;

  beforeEach(() => {
    vi.clearAllMocks();
    fixture = fixtureLedger();
    vi.mocked(getCurrentBusinessAccess).mockResolvedValue({ business, ledger: fixture.ledger });
  });

  it("passes only the authenticated business to the month reader and applies no-store", async () => {
    vi.mocked(readCalendarMonth).mockResolvedValue({ month: "2026-11", projects: [], events: [], roleOptions: [], notes: null });
    const response = await GET(new Request(`${origin}/api/calendar?month=2026-11&business=another-business`));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(readCalendarMonth).toHaveBeenCalledWith(business.id, "2026-11", fixture.ledger);
  });

  it.each([
    { kind: "task", table: "project_tasks", dateField: "dueDate" },
    { kind: "agenda", table: "project_timeline_entries", dateField: "scheduledAt" },
  ])("returns the original $kind on retry without writing a duplicate", async ({ kind, table, dateField }) => {
    const values = { kind, [dateField]: "2026-11-25", projectId, requestId, title: "Original item", entryType: "fitting" };
    const original = await calendarPost(values);
    expect(original.status).toBe(200);

    const retry = await calendarPost(values);
    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual(await original.json());
    const changedRetry = await calendarPost({ ...values, title: "Changed retry" });
    expect(changedRetry.status).toBe(422);
    expect(fixture.tables.get(table)).toHaveLength(1);
  });

  it("rejects requests without business access or from a different origin", async () => {
    const values = { kind: "task", projectId, requestId, title: "Blocked item", dueDate: "2026-11-25" };
    expect((await calendarPost(values, "http://example.invalid")).status).toBe(403);
    vi.mocked(getCurrentBusinessAccess).mockResolvedValue({ redirectTo: "/signin", status: 401 });
    expect((await calendarPost(values)).status).toBe(401);
    expect(fixture.tables.get("project_tasks")).toBeUndefined();
  });

  it("returns confirmed monthly notes", async () => {
    const response = await calendarPost({ kind: "notes", month: "2026-11", focus: "Test focus", notes: "Test notes" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ notes: { focus: "Test focus", notes: "Test notes", updatedAt: "revision-2" } });
  });
});
