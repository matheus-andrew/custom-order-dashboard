import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { getCurrentBusinessAccess } from "@/lib/business-context";
import { readMaterials } from "@/lib/materials/snapshot";
import { stockPurchaseRetryAvailable } from "@/lib/materials/capabilities";

vi.mock("@/lib/business-context", () => ({ getCurrentBusinessAccess: vi.fn() }));
vi.mock("@/lib/materials/snapshot", () => ({ readMaterials: vi.fn() }));
vi.mock("@/lib/materials/capabilities", () => ({ stockPurchaseRetryAvailable: vi.fn() }));

const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;
const ledger = { auth: { getUser: async () => ({ data: { user: { id: "profile-a" } }, error: null }) } } as unknown as Extract<Awaited<ReturnType<typeof getCurrentBusinessAccess>>, { ledger: unknown }>["ledger"];

describe("materials snapshot", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCurrentBusinessAccess).mockResolvedValue({ business, ledger });
    vi.mocked(readMaterials).mockResolvedValue({ items: [], balances: [], purchases: [], projects: [], materialNeeds: [], totalStockValue: 0, totalAvailableSkus: 0 });
    vi.mocked(stockPurchaseRetryAvailable).mockResolvedValue(true);
  });

  it("reads only the authenticated business and prevents shared caching", async () => {
    const response = await GET(new Request("http://localhost/api/materials", { headers: { "x-ledger-scope": "profile-a:business-a" } }));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(readMaterials).toHaveBeenCalledWith("business-a", ledger);
    expect(await response.json()).toMatchObject({ safeStockPurchaseRetry: true });
    expect(stockPurchaseRetryAvailable).toHaveBeenCalledWith("profile-a");
  });

  it("rejects a changed account before reading any stock data", async () => {
    const response = await GET(new Request("http://localhost/api/materials", { headers: { "x-ledger-scope": "profile-b:business-a" } }));
    expect(response.status).toBe(409);
    expect(readMaterials).not.toHaveBeenCalled();
    expect(stockPurchaseRetryAvailable).not.toHaveBeenCalled();
  });

  it("reports when the database migration is not installed", async () => {
    vi.mocked(stockPurchaseRetryAvailable).mockResolvedValue(false);
    const response = await GET(new Request("http://localhost/api/materials", { headers: { "x-ledger-scope": "profile-a:business-a" } }));
    expect(await response.json()).toMatchObject({ safeStockPurchaseRetry: false });
  });
});
