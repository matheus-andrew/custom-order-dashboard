import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMeasurementSetAction } from "./actions";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(`REDIRECT:${path}`); } }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/neon/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/business-context", () => ({ requireCurrentBusiness: vi.fn() }));

const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;
const clientId = "28e086a3-4f9f-4b52-a3a7-c900929ab7eb";
const requestId = "7f89d6f2-f77c-4480-a229-59f369201873";

function measurementForm(id = requestId, chest = "92") {
  const data = new FormData();
  for (const [key, value] of Object.entries({ requestId: id, clientId, measuredAt: "2026-11-21", notes: "", title: "Ukuran Melati", returnTo: `/clients/${clientId}`, lingkar_dada: chest, pinggang: "70" })) data.set(key, value);
  return data;
}

describe("measurement creation retry", () => {
  let rows: Array<Record<string, unknown>>;
  let inserts: Array<Record<string, unknown>>;

  beforeEach(() => {
    vi.clearAllMocks();
    rows = [];
    inserts = [];
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    const from = () => {
      const filters = new Map<string, unknown>();
      const query = {
        select: () => query,
        eq: (key: string, value: unknown) => { filters.set(key, value); return query; },
        maybeSingle: async <T,>() => ({ data: (rows.find((row) => [...filters].every(([key, value]) => row[key] === value)) as T | undefined) ?? null, error: null }),
        insert: async (row: Record<string, unknown>) => {
          inserts.push(row);
          rows.push(row);
          return { error: null };
        },
      };
      return query;
    };
    vi.mocked(createClient).mockResolvedValue({ from } as unknown as Awaited<ReturnType<typeof createClient>>);
  });

  it("uses the request ID as the row ID and accepts only one insertion after a lost response", async () => {
    await expect(createMeasurementSetAction(measurementForm())).resolves.toMatchObject({ ok: true, clientId });
    await expect(createMeasurementSetAction(measurementForm())).resolves.toMatchObject({ ok: false, duplicate: true, clientId });
    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({ id: requestId, business_id: business.id, client_id: clientId, measurements: { lingkar_dada: "92", pinggang: "70" } });
  });

  it("does not reuse a request ID for changed measurements", async () => {
    await createMeasurementSetAction(measurementForm());
    await expect(createMeasurementSetAction(measurementForm(requestId, "96"))).resolves.toMatchObject({ ok: false, duplicate: true });
    expect(inserts).toHaveLength(1);
    expect(inserts[0].measurements).toMatchObject({ lingkar_dada: "92" });
  });

  it("retains retry safety when the insert returns an ambiguous error", async () => {
    const ledger = await createClient();
    const from = vi.mocked(ledger.from);
    const originalFrom = from.bind(ledger);
    let inserted = false;
    vi.mocked(createClient).mockResolvedValue({ from: ((table: string) => {
      const query = originalFrom(table) as unknown as { insert: (row: Record<string, unknown>) => Promise<{ error: { message: string } | null }> };
      return Object.assign(query, { insert: async (row: Record<string, unknown>) => { inserted = true; rows.push(row); return { error: { message: "connection lost after commit" } }; } });
    }) } as unknown as Awaited<ReturnType<typeof createClient>>);

    await expect(createMeasurementSetAction(measurementForm())).resolves.toMatchObject({ ok: false, uncertain: true });
    expect(inserted).toBe(true);
    await expect(createMeasurementSetAction(measurementForm())).resolves.toMatchObject({ ok: false, duplicate: true });
    expect(rows).toHaveLength(1);
  });
});
