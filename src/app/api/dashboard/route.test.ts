import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { getCurrentBusinessAccess } from "@/lib/business-context";
import { readDashboard } from "@/lib/dashboard/snapshot";

vi.mock("@/lib/business-context", () => ({ getCurrentBusinessAccess: vi.fn() }));
vi.mock("@/lib/dashboard/snapshot", () => ({ readDashboard: vi.fn() }));
const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;
const ledger = { auth: { getUser: async () => ({ data: { user: { id: "profile-a" } } }) } } as unknown as Extract<Awaited<ReturnType<typeof getCurrentBusinessAccess>>, { ledger: unknown }>["ledger"];

describe("dashboard snapshot", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCurrentBusinessAccess).mockResolvedValue({ business, ledger });
    vi.mocked(readDashboard).mockResolvedValue({} as Awaited<ReturnType<typeof readDashboard>>);
  });
  it("serves owner-only computed data with no shared caching", async () => {
    const response = await GET(new Request("http://localhost/api/dashboard", { headers: { "x-ledger-scope": "profile-a:business-a" } }));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(readDashboard).toHaveBeenCalledWith("business-a", ledger);
  });
  it("does not calculate financial data for staff or a changed profile", async () => {
    vi.mocked(getCurrentBusinessAccess).mockResolvedValue({ business: { ...business, role: "staff" }, ledger });
    expect((await GET(new Request("http://localhost/api/dashboard", { headers: { "x-ledger-scope": "profile-a:business-a" } }))).status).toBe(403);
    vi.mocked(getCurrentBusinessAccess).mockResolvedValue({ business, ledger });
    expect((await GET(new Request("http://localhost/api/dashboard", { headers: { "x-ledger-scope": "other:business-a" } }))).status).toBe(409);
    expect(readDashboard).not.toHaveBeenCalled();
  });
});
