import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { getCurrentBusinessAccess } from "@/lib/business-context";
import { readProjectList } from "@/lib/projects/list";

vi.mock("@/lib/business-context", () => ({ getCurrentBusinessAccess: vi.fn() }));
vi.mock("@/lib/projects/list", () => ({ readProjectList: vi.fn() }));

const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;
const ledger = { auth: { getUser: async () => ({ data: { user: { id: "profile-a" } }, error: null }) } } as unknown as Extract<Awaited<ReturnType<typeof getCurrentBusinessAccess>>, { ledger: unknown }>["ledger"];

describe("project snapshots", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCurrentBusinessAccess).mockResolvedValue({ business, ledger });
    vi.mocked(readProjectList).mockResolvedValue([]);
  });

  it("loads server-calculated project data for the authenticated business only", async () => {
    const response = await GET(new Request("http://localhost/api/projects", { headers: { "x-ledger-scope": "profile-a:business-a" } }));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(readProjectList).toHaveBeenCalledWith("business-a", ledger);
  });

  it("rejects a changed account before reading project data", async () => {
    const response = await GET(new Request("http://localhost/api/projects", { headers: { "x-ledger-scope": "profile-b:business-a" } }));
    expect(response.status).toBe(409);
    expect(readProjectList).not.toHaveBeenCalled();
  });
});
