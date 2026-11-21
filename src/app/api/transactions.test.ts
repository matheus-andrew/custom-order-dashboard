import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as payments } from "./payments/route";
import { GET as expenses } from "./expenses/route";
import { getCurrentBusinessAccess } from "@/lib/business-context";

vi.mock("@/lib/business-context", () => ({ getCurrentBusinessAccess: vi.fn() }));
const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;

describe.each([["payments", payments], ["expenses", expenses]] as const)("%s snapshot", (table, GET) => {
  const eq = vi.fn();
  const from = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    const query = { select: () => query, eq: (...args: unknown[]) => { eq(...args); return query; }, order: () => query, returns: async () => ({ data: [], error: null }) };
    from.mockReturnValue(query);
    const ledger = { from, auth: { getUser: async () => ({ data: { user: { id: "profile-a" } } }) } } as unknown as Extract<Awaited<ReturnType<typeof getCurrentBusinessAccess>>, { ledger: unknown }>["ledger"];
    vi.mocked(getCurrentBusinessAccess).mockResolvedValue({ business, ledger });
  });

  it("reads confirmed transactions only for the selected business", async () => {
    const response = await GET(new Request(`http://localhost/api/${table}`, { headers: { "x-ledger-scope": "profile-a:business-a" } }));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(from).toHaveBeenCalledWith(table);
    expect(eq).toHaveBeenCalledWith("business_id", business.id);
  });

  it("refuses to read after an account change", async () => {
    const response = await GET(new Request(`http://localhost/api/${table}`, { headers: { "x-ledger-scope": "profile-b:business-a" } }));
    expect(response.status).toBe(409);
    expect(from).not.toHaveBeenCalled();
  });
});
