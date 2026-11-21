import { describe, expect, it, vi } from "vitest";
import { readSettings } from "./snapshot";
import { listBusinessesForAccountDeletion } from "@/lib/neon/account-deletion";
import type { createClient } from "@/lib/neon/server";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/neon/account-deletion", () => ({ listBusinessesForAccountDeletion: vi.fn().mockResolvedValue(null) }));

describe("settings reads", () => {
  it("does not load business members or subscriptions for staff", async () => {
    vi.clearAllMocks();
    const from = vi.fn(); const rpc = vi.fn();
    const ledger = { from, rpc } as unknown as Awaited<ReturnType<typeof createClient>>;
    const result = await readSettings({ id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: "A", role: "staff" }, ledger);
    expect(from).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
    expect(listBusinessesForAccountDeletion).toHaveBeenCalledOnce();
    expect(result).toMatchObject({ members: [], subscription: null, ownedBusinesses: null });
  });
});
