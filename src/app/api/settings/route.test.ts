import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { getCurrentBusinessAccess } from "@/lib/business-context";
import { readSettings } from "@/lib/settings/snapshot";

vi.mock("@/lib/business-context", () => ({ getCurrentBusinessAccess: vi.fn() }));
vi.mock("@/lib/settings/snapshot", () => ({ readSettings: vi.fn() }));
const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;
const ledger = { auth: { getUser: async () => ({ data: { user: { id: "profile-a" } } }) } } as unknown as Extract<Awaited<ReturnType<typeof getCurrentBusinessAccess>>, { ledger: unknown }>["ledger"];

describe("settings snapshot", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCurrentBusinessAccess).mockResolvedValue({ business, ledger });
    vi.mocked(readSettings).mockResolvedValue({} as Awaited<ReturnType<typeof readSettings>>);
  });
  it("reads settings for the authorized business with private no-store headers", async () => {
    const response = await GET(new Request("http://localhost/api/settings", { headers: { "x-ledger-scope": "profile-a:business-a" } }));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(readSettings).toHaveBeenCalledWith(business, ledger);
  });
  it("does not load account settings after the account or business changes", async () => {
    const response = await GET(new Request("http://localhost/api/settings", { headers: { "x-ledger-scope": "profile-b:business-a" } }));
    expect(response.status).toBe(409);
    expect(readSettings).not.toHaveBeenCalled();
  });
});
