import { beforeEach, describe, expect, it, vi } from "vitest";
import { addStaffMemberAction, removeStaffMemberAction } from "./actions";
import { requireCurrentBusiness, requireOwner } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/business-context", () => ({ requireCurrentBusiness: vi.fn(), requireOwner: vi.fn() }));
vi.mock("@/lib/neon/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/neon/auth", () => ({ getNeonAuth: vi.fn() }));
vi.mock("@/lib/neon/account-deletion", () => ({ deleteCurrentAccount: vi.fn() }));

const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;
const memberId = "28e086a3-4f9f-4b52-a3a7-c900929ab7eb";
const form = (key: string, value: string) => { const data = new FormData(); data.set(key, value); return data; };

describe("staff actions", () => {
  let rpc: ReturnType<typeof vi.fn>;
  let existing: { id: string; role: string } | null;
  beforeEach(() => {
    vi.clearAllMocks(); existing = null;
    rpc = vi.fn();
    const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: existing, error: null }) };
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    vi.mocked(createClient).mockResolvedValue({ rpc, from: () => query } as unknown as Awaited<ReturnType<typeof createClient>>);
  });
  it("reports invalid and unregistered email without redirecting or losing input", async () => {
    expect(await addStaffMemberAction(form("email", "invalid"))).toMatchObject({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockResolvedValue({ data: null, error: { message: "Staff harus sign up terlebih dahulu" } });
    expect(await addStaffMemberAction(form("email", "staff@example.invalid"))).toMatchObject({ ok: false, error: "Staff harus sign up terlebih dahulu" });
    expect(requireOwner).toHaveBeenCalledWith(business);
  });
  it("treats retry of an already removed staff member as complete", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "Staff member not found" } });
    expect(await removeStaffMemberAction(form("memberId", memberId))).toMatchObject({ ok: true });
  });
  it("does not treat an existing member or a database failure as removed", async () => {
    existing = { id: memberId, role: "staff" };
    rpc.mockResolvedValue({ data: null, error: { message: "connection lost" } });
    expect(await removeStaffMemberAction(form("memberId", memberId))).toMatchObject({ ok: false });
  });
});
