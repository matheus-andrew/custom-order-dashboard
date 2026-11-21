import { beforeEach, describe, expect, it, vi } from "vitest";
import { renameBusinessAction, saveBusinessPhoto } from "./actions";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/business-context", () => ({ requireCurrentBusiness: vi.fn(), requireOwner: vi.fn() }));
vi.mock("@/lib/neon/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/neon/auth", () => ({ getNeonAuth: vi.fn() }));
vi.mock("@/lib/neon/account-deletion", () => ({ deleteCurrentAccount: vi.fn() }));
vi.mock("sharp", () => ({ default: () => {
  const image = { metadata: async () => ({ format: "png" }), rotate: () => image, resize: () => image, webp: () => image, toBuffer: async () => Buffer.from("photo") };
  return image;
} }));

const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;
describe("business profile edits", () => {
  let row: Record<string, unknown>;
  beforeEach(() => {
    row = { id: business.id, name: "Atelier", photo_data: null, xmin: "1" };
    const from = () => {
      const filters = new Map<string, unknown>(); let changes: Record<string, unknown> | null = null;
      const query = {
        update: (values: Record<string, unknown>) => { changes = values; return query; },
        select: () => query,
        eq: (key: string, value: unknown) => { filters.set(key, value); return query; },
        maybeSingle: async () => {
          if (![...filters].every(([key, value]) => row[key] === value)) return { data: null, error: null };
          if (changes) Object.assign(row, changes, { xmin: "2" });
          return { data: { ...row }, error: null };
        },
      }; return query;
    };
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    vi.mocked(createClient).mockResolvedValue({ from } as unknown as Awaited<ReturnType<typeof createClient>>);
  });
  it("prevents a stale name from overwriting a newer photo edit", async () => {
    const photo = new FormData(); photo.set("version", "1"); photo.set("photo", new File(["data"], "test.png", { type: "image/png" }));
    expect(await saveBusinessPhoto(photo)).toMatchObject({ ok: true, version: "2" });
    const name = new FormData(); name.set("version", "1"); name.set("businessName", "New Name");
    expect(await renameBusinessAction(name)).toMatchObject({ ok: false, conflict: true, current: { xmin: "2", name: "Atelier" } });
    expect(row.name).toBe("Atelier");
  });
  it("requires a row version before writing", async () => {
    const name = new FormData(); name.set("businessName", "New Name");
    expect(await renameBusinessAction(name)).toMatchObject({ ok: false });
    expect(row.name).toBe("Atelier");
  });
});
