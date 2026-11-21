import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { getCurrentBusinessAccess } from "@/lib/business-context";

vi.mock("@/lib/business-context", () => ({ getCurrentBusinessAccess: vi.fn() }));
const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;

describe("client snapshots", () => {
  let reads: string[];
  beforeEach(() => {
    reads = [];
    const from = (table: string) => {
      reads.push(table);
      const query = { select: () => query, eq: () => query, order: () => query, returns: async () => ({ data: [{ id: "client-a", name: "Client" }], error: null }) };
      return query;
    };
    const ledger = { auth: { getUser: async () => ({ data: { user: { id: "profile-a" } }, error: null }) }, from };
    vi.mocked(getCurrentBusinessAccess).mockResolvedValue({ business, ledger: ledger as unknown as Extract<Awaited<ReturnType<typeof getCurrentBusinessAccess>>, { ledger: unknown }>["ledger"] });
  });

  it("returns the current business clients with private no-store headers", async () => {
    const response = await GET(new Request("http://localhost/api/clients", { headers: { "x-ledger-scope": "profile-a:business-a" } }));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual([{ id: "client-a", name: "Client" }]);
    expect(reads).toEqual(["clients"]);
  });

  it("rejects a changed business before reading client data", async () => {
    const response = await GET(new Request("http://localhost/api/clients", { headers: { "x-ledger-scope": "profile-a:business-b" } }));
    expect(response.status).toBe(409);
    expect(reads).toEqual([]);
  });
});
