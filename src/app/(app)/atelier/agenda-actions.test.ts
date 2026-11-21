import { beforeEach, describe, expect, it, vi } from "vitest";
import { updateTimelineEntryStatusAction } from "./actions";
import { createClient } from "@/lib/neon/server";
import { requireCurrentBusiness } from "@/lib/business-context";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/neon/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/business-context", () => ({ requireCurrentBusiness: vi.fn() }));

const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;
const projectId = "955ca238-0db9-4715-a1b8-6801c3f4653a";
const entryId = "28e086a3-4f9f-4b52-a3a7-c900929ab7eb";

function draft(status: string, updatedAt: string) {
  const data = new FormData();
  for (const [key, value] of Object.entries({ projectId, entryId, status, updatedAt })) data.set(key, value);
  return data;
}

describe("agenda status", () => {
  let row: Record<string, unknown>;
  beforeEach(() => {
    vi.clearAllMocks();
    row = { id: entryId, project_id: projectId, business_id: business.id, title: "Fitting", status: "scheduled", updated_at: "old" };
    const from = () => {
      const filters = new Map<string, unknown>();
      let changes: Record<string, unknown> | null = null;
      const query = {
        select: () => query,
        eq: (key: string, value: unknown) => { filters.set(key, value); return query; },
        update: (value: Record<string, unknown>) => { changes = value; return query; },
        maybeSingle: async () => {
          if (![...filters].every(([key, value]) => row[key] === value)) return { data: null, error: null };
          if (changes) Object.assign(row, changes, { updated_at: "new" });
          return { data: { ...row }, error: null };
        },
      };
      return query;
    };
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    vi.mocked(createClient).mockResolvedValue({ from } as unknown as Awaited<ReturnType<typeof createClient>>);
  });

  it("rejects a stale status change without overwriting the newer status", async () => {
    expect(await updateTimelineEntryStatusAction(draft("completed", "old"))).toMatchObject({ ok: true, updatedAt: "new" });
    expect(await updateTimelineEntryStatusAction(draft("cancelled", "old"))).toMatchObject({ ok: false, conflict: true, updatedAt: "new", current: { status: "completed" } });
    expect(row.status).toBe("completed");
  });

  it("does not modify or expose an agenda belonging to a different business", async () => {
    row.business_id = "business-b";
    const result = await updateTimelineEntryStatusAction(draft("completed", "old"));
    expect(result).toMatchObject({ ok: false, conflict: true });
    expect(result.current).toBeUndefined();
    expect(row.status).toBe("scheduled");
  });
});
