import { beforeEach, describe, expect, it, vi } from "vitest";
import { createBusinessOnceAction } from "./actions";
import { getLedgerAccess } from "@/lib/neon/server";
import { withProfileTransaction } from "@/lib/neon/database";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(`REDIRECT:${path}`); } }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/neon/server", () => ({ getLedgerAccess: vi.fn() }));
vi.mock("@/lib/neon/database", () => ({ withProfileTransaction: vi.fn() }));

const requestId = "7f89d6f2-f77c-4480-a229-59f369201873";
const profileId = "28e086a3-4f9f-4b52-a3a7-c900929ab7eb";

function form(values: { businessName?: string; businessType?: string; requestId?: string } = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({ businessName: "Atelier Melati", businessType: "atelier", requestId, ...values })) {
    if (value !== undefined) data.set(key, value);
  }
  return data;
}

type BusinessRow = { id: string; owner_user_id: string; name: string; business_type: string };
type State = { businesses: BusinessRow[]; members: unknown[]; subscriptions: unknown[] };

describe("idempotent business creation action", () => {
  let state: State;
  let failOn: "businesses" | "members" | undefined;
  let failAfterCommit: boolean;

  beforeEach(() => {
    vi.clearAllMocks();
    state = { businesses: [], members: [], subscriptions: [] };
    failOn = undefined;
    failAfterCommit = false;
    vi.mocked(getLedgerAccess).mockResolvedValue({ profileId, ledger: {} } as Awaited<ReturnType<typeof getLedgerAccess>>);
    vi.mocked(withProfileTransaction).mockImplementation(async (_profile, work) => {
      const staged: State = structuredClone(state);
      const database = { query: async (sql: string, values: unknown[] = []) => {
        if (sql.includes("select pg_advisory_xact_lock")) return { rows: [] };
        if (sql.includes("from public.businesses where id=")) {
          const [id, owner] = values;
          return { rows: staged.businesses.filter((row) => row.id === id && row.owner_user_id === owner) };
        }
        if (sql.includes("select id from public.profiles")) return { rows: [{ id: profileId }] };
        if (sql.includes("insert into public.businesses")) {
          if (failOn === "businesses") throw new Error("simulated business insert failure");
          const [id, owner_user_id, name, business_type] = values as string[];
          if (staged.businesses.some((row) => row.id === id)) throw Object.assign(new Error('duplicate key value violates unique constraint "businesses_pkey"'), { code: "23505" });
          staged.businesses.push({ id, owner_user_id, name, business_type });
          return { rows: [{ id }] };
        }
        if (sql.includes("insert into public.business_members")) {
          if (failOn === "members") throw new Error("simulated membership insert failure");
          staged.members.push(values);
          return { rows: [] };
        }
        if (sql.includes("select id from public.plans")) return { rows: [{ id: "free-plan" }] };
        if (sql.includes("insert into public.subscriptions")) { staged.subscriptions.push(values); return { rows: [] }; }
        throw new Error(`Unexpected SQL: ${sql}`);
      } };
      const result = await work(database as never);
      state = staged;
      if (failAfterCommit) { failAfterCommit = false; throw new Error("connection lost after commit"); }
      return result;
    });
  });

  it("creates a business, owner membership and subscription in one transaction", async () => {
    await expect(createBusinessOnceAction(form())).resolves.toEqual({ ok: true, businessId: requestId });
    expect(withProfileTransaction).toHaveBeenCalledTimes(1);
    expect(withProfileTransaction).toHaveBeenCalledWith(profileId, expect.any(Function));
    expect(state.businesses).toEqual([{ id: requestId, owner_user_id: profileId, name: "Atelier Melati", business_type: "atelier" }]);
    expect(state.members).toHaveLength(1);
    expect(state.subscriptions).toHaveLength(1);
  });

  it("returns the same business after the server commits but the response is lost", async () => {
    failAfterCommit = true;
    await expect(createBusinessOnceAction(form())).resolves.toMatchObject({ ok: false, uncertain: true });
    await expect(createBusinessOnceAction(form())).resolves.toEqual({ ok: true, businessId: requestId });
    expect(state.businesses).toHaveLength(1);
    expect(state.members).toHaveLength(1);
    expect(state.subscriptions).toHaveLength(1);
  });

  it("rejects changed details when a request ID is reused", async () => {
    await createBusinessOnceAction(form());
    await expect(createBusinessOnceAction(form({ businessName: "Nama lain" }))).resolves.toMatchObject({ ok: false, conflict: true, uncertain: false });
    expect(state.businesses).toHaveLength(1);
  });

  it("rolls back a partial business when membership insertion fails", async () => {
    failOn = "members";
    await expect(createBusinessOnceAction(form())).resolves.toMatchObject({ ok: false, uncertain: true });
    expect(state).toEqual({ businesses: [], members: [], subscriptions: [] });
  });

  it("rejects invalid request IDs before opening a transaction", async () => {
    await expect(createBusinessOnceAction(form({ requestId: "invalid" }))).resolves.toMatchObject({ ok: false, uncertain: false });
    expect(withProfileTransaction).not.toHaveBeenCalled();
  });
});
