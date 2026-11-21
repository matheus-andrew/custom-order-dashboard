import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { getCurrentBusinessAccess } from "@/lib/business-context";
import { readReport } from "@/lib/reports/snapshot";

vi.mock("@/lib/business-context", () => ({ getCurrentBusinessAccess: vi.fn() }));
vi.mock("@/lib/reports/snapshot", () => ({ readReport: vi.fn() }));
const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;
const ledger = { auth: { getUser: async () => ({ data: { user: { id: "profile-a" } } }) } } as unknown as Extract<Awaited<ReturnType<typeof getCurrentBusinessAccess>>, { ledger: unknown }>["ledger"];

describe("report snapshot", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCurrentBusinessAccess).mockResolvedValue({ business, ledger });
    vi.mocked(readReport).mockResolvedValue({} as Awaited<ReturnType<typeof readReport>>);
  });
  it("returns owner-only financial results without shared caching", async () => {
    const response = await GET(new Request("http://localhost/api/reports", { headers: { "x-ledger-scope": "profile-a:business-a" } }));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(readReport).toHaveBeenCalledWith(business.id, business.name, ledger);
  });
  it("denies staff and changed accounts before loading financial results", async () => {
    vi.mocked(getCurrentBusinessAccess).mockResolvedValue({ business: { ...business, role: "staff" }, ledger });
    expect((await GET(new Request("http://localhost/api/reports", { headers: { "x-ledger-scope": "profile-a:business-a" } }))).status).toBe(403);
    vi.mocked(getCurrentBusinessAccess).mockResolvedValue({ business, ledger });
    expect((await GET(new Request("http://localhost/api/reports", { headers: { "x-ledger-scope": "other:business-a" } }))).status).toBe(409);
    expect(readReport).not.toHaveBeenCalled();
  });
});
