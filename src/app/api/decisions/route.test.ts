import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { getCurrentBusinessAccess } from "@/lib/business-context";

vi.mock("@/lib/business-context", () => ({ getCurrentBusinessAccess: vi.fn() }));

const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;

describe("decision snapshots", () => {
  const scope = "profile-a:business-a";
  let reads: string[];

  beforeEach(() => {
    reads = [];
    const from = (table: string) => {
      reads.push(table);
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        returns: async () => ({ data: table === "projects" ? [{ id: "project-a", name: "Project" }] : [], error: null }),
      };
      return query;
    };
    const ledger = { auth: { getUser: async () => ({ data: { user: { id: "profile-a" } }, error: null }) }, from };
    vi.mocked(getCurrentBusinessAccess).mockResolvedValue({ business, ledger: ledger as unknown as Extract<Awaited<ReturnType<typeof getCurrentBusinessAccess>>, { ledger: unknown }>["ledger"] });
  });

  it("returns authorized business data with private no-store headers", async () => {
    const result = await GET(new Request("http://localhost/api/decisions", { headers: { "x-ledger-scope": scope } }));
    expect(result.status).toBe(200);
    expect(result.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await result.json()).toEqual({ projects: [{ id: "project-a", name: "Project" }], decisions: [] });
    expect(reads).toEqual(["projects", "project_decisions"]);
  });

  it("rejects a stale scope before reading any business data", async () => {
    const result = await GET(new Request("http://localhost/api/decisions", { headers: { "x-ledger-scope": "profile-b:business-a" } }));
    expect(result.status).toBe(409);
    expect(reads).toEqual([]);
  });

  it("rejects an expired session", async () => {
    vi.mocked(getCurrentBusinessAccess).mockResolvedValue({ redirectTo: "/signin", status: 401 });
    const result = await GET(new Request("http://localhost/api/decisions", { headers: { "x-ledger-scope": scope } }));
    expect(result.status).toBe(401);
    expect(reads).toEqual([]);
  });
});
