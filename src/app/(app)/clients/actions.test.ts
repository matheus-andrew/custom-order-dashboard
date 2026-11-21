import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClientAction, updateClientAction } from "./actions";
import { createClient } from "@/lib/neon/server";
import { requireCurrentBusiness } from "@/lib/business-context";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/neon/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/business-context", () => ({ requireCurrentBusiness: vi.fn() }));

const id = "28e086a3-4f9f-4b52-a3a7-c900929ab7eb";
const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

function fixture() {
  type Row = Record<string, unknown>;
  const rows: Row[] = [];
  let revision = 0;
  const from = () => {
    const filters = new Map<string, unknown>();
    let changes: Row | null = null;
    const matching = () => rows.filter((row) => [...filters].every(([key, value]) => row[key] === value));
    const query = {
      select: () => query,
      eq: (key: string, value: unknown) => { filters.set(key, value); return query; },
      update: (value: Row) => { changes = value; return query; },
      maybeSingle: async () => {
        const row = matching()[0];
        if (!row) return { data: null, error: null };
        if (changes) Object.assign(row, changes, { xmin: String(++revision) });
        return { data: { ...row }, error: null };
      },
      insert: async (row: Row) => {
        if (rows.some((existing) => existing.id === row.id)) return { data: null, error: { message: "duplicate" } };
        rows.push({ ...row, xmin: String(++revision) });
        return { data: null, error: null };
      },
    };
    return query;
  };
  return { rows, ledger: { from } };
}

describe("client writes", () => {
  let data: ReturnType<typeof fixture>;
  beforeEach(() => {
    vi.clearAllMocks();
    data = fixture();
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    vi.mocked(createClient).mockResolvedValue(data.ledger as unknown as Awaited<ReturnType<typeof createClient>>);
  });

  it("retries an uncertain creation using the original ID without duplicates", async () => {
    const draft = form({ requestId: id, name: "Loren", email: "", phone: "", notes: "" });
    expect(await createClientAction(draft)).toEqual({ ok: true });
    expect(await createClientAction(draft)).toEqual({ ok: true });
    expect(data.rows).toHaveLength(1);
    draft.set("name", "Another client");
    expect((await createClientAction(draft)).ok).toBe(false);
    expect(data.rows).toHaveLength(1);
  });

  it("retains the first edit when another editor submits an older version", async () => {
    await createClientAction(form({ requestId: id, name: "Loren", email: "", phone: "", notes: "" }));
    const first = form({ clientId: id, version: "1", name: "Loren Updated", email: "", phone: "", notes: "" });
    const stale = form({ clientId: id, version: "1", name: "Old Draft", email: "", phone: "", notes: "" });
    expect(await updateClientAction(first)).toMatchObject({ ok: true, version: "2" });
    expect(await updateClientAction(stale)).toMatchObject({ ok: false, conflict: true, current: { name: "Loren Updated", xmin: "2" } });
    expect(data.rows[0].name).toBe("Loren Updated");
  });
});
