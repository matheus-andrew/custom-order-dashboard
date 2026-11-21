import { beforeEach, describe, expect, it, vi } from "vitest";
import { createProjectAction, updateProjectAction } from "./actions";
import { getLedgerAccess, createClient } from "@/lib/neon/server";
import { withProfileTransaction } from "@/lib/neon/database";
import { requireCurrentBusiness } from "@/lib/business-context";

vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(`REDIRECT:${path}`); } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/neon/server", () => ({ getLedgerAccess: vi.fn(), createClient: vi.fn() }));
vi.mock("@/lib/neon/database", () => ({ withProfileTransaction: vi.fn() }));
vi.mock("@/lib/business-context", () => ({ requireCurrentBusiness: vi.fn() }));

const clientId = "28e086a3-4f9f-4b52-a3a7-c900929ab7eb";
const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;
const projectId = "7f89d6f2-f77c-4480-a229-59f369201873";
const currentVersion = "2026-11-21T04:00:00.000Z";
const currentCostingVersion = "2026-11-21T03:00:00.000Z";
function editForm(version = currentVersion, estimationMode = "manual", costingVersion = currentCostingVersion) {
  const data = new FormData();
  const quotationPayload = JSON.stringify({ costLines: [{ amount: 100, category: "worker", label: "Sewing" }], materialLines: [], finalQuotedAmount: 200, rentMultiplier: 2, sellMultiplier: 3, targetMarginPercent: 50 });
  for (const [key, value] of Object.entries({ projectId, version, costingVersion, name: "Dress updated", projectType: "Dress", status: "inquiry", deadlineDate: "", notes: "", estimationMode, quotationPayload, quotedAmount: "300", estimatedCostAmount: "120" })) data.set(key, value);
  return data;
}
function form() {
  const data = new FormData();
  for (const [key, value] of Object.entries({ requestId: "7f89d6f2-f77c-4480-a229-59f369201873", clientId, deadlineDate: "", notes: "", projectType: "", name: "Dress", status: "inquiry", estimationMode: "quotation", estimatedCostAmount: "0", quotedAmount: "0", quotationPayload: JSON.stringify({ costLines: [{ amount: 100, category: "worker", label: "Sewing" }], materialLines: [], finalQuotedAmount: 200, rentMultiplier: 2, sellMultiplier: 3, targetMarginPercent: 50 }) })) data.set(key, value);
  return data;
}

describe("project creation transaction", () => {
  let committed: string[];
  let failOn: string | undefined;
  let clientFound: boolean;
  let projectExists: boolean;
  let writes: string[];
  beforeEach(() => {
    vi.clearAllMocks(); committed = []; failOn = undefined; clientFound = true; projectExists = false; writes = [];
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    vi.mocked(createClient).mockResolvedValue({} as Awaited<ReturnType<typeof createClient>>);
    vi.mocked(getLedgerAccess).mockResolvedValue({ profileId: "profile-a", ledger: {} } as Awaited<ReturnType<typeof getLedgerAccess>>);
    vi.mocked(withProfileTransaction).mockImplementation(async (_profile, work) => {
      const staged: string[] = [];
      const database = { query: async (sql: string, values?: unknown[]) => {
        if (sql.includes("select id, updated_at::text as updated_at")) return { rows: [{ id: projectId, updated_at: currentVersion, name: "Dress", status: "inquiry", quoted_amount: 200, estimated_cost_amount: 100 }] };
        if (sql.includes("select id from public.projects")) return { rows: projectExists ? [{ id: projectId }] : [] };
        if (sql.includes("select line_cost from public.project_costing_material_lines")) return { rows: [] };
        if (sql.includes("select amount from public.project_costing_cost_lines")) return { rows: [] };
        if (sql.includes("version_matches") && sql.includes("from public.project_costings")) return { rows: [{ id: "7f89d6f2-f77c-4480-a229-59f369201873", version: currentCostingVersion, version_matches: values?.[2] === currentCostingVersion, notes: null, rent_multiplier: 2, sell_multiplier: 3, target_margin_percent: 50 }] };
        if (sql.includes("select id from public.project_costings")) return { rows: [{ id: "7f89d6f2-f77c-4480-a229-59f369201873" }] };
        if (sql.includes("select id from public.clients")) return { rows: clientFound ? [{ id: clientId }] : [] };
        const table = /(?:insert into|update|delete from) public\.([a-z_]+)/.exec(sql)?.[1];
        if (table === failOn) throw new Error("simulated failure");
        if (table) { staged.push(table); writes.push(table); }
        return { rows: [{ id: "7f89d6f2-f77c-4480-a229-59f369201873" }] };
      } };
      const result = await work(database as never);
      committed.push(...staged);
      if (staged.includes("projects")) projectExists = true;
      return result;
    });
  });
  it("creates project, default tasks and quotation in one transaction", async () => {
    await expect(createProjectAction(form())).resolves.toMatchObject({ ok: true, projectId: "7f89d6f2-f77c-4480-a229-59f369201873" });
    expect(withProfileTransaction).toHaveBeenCalledTimes(1);
    expect(committed).toContain("projects");
    expect(committed).toContain("project_tasks");
    expect(committed).toContain("project_costings");
    expect(committed).toContain("project_costing_cost_lines");
  });
  it("leaves no partial project when quotation insertion fails", async () => {
    failOn = "project_costing_cost_lines";
    await expect(createProjectAction(form())).resolves.toMatchObject({ ok: false, error: "simulated failure", uncertain: true });
    expect(committed).toEqual([]);
  });
  it("updates only when the loaded project version is current", async () => {
    await expect(updateProjectAction(editForm())).resolves.toMatchObject({ ok: true, projectId });
    expect(writes).toContain("projects");
  });
  it("rolls project and quotation edits back together when a quotation line fails", async () => {
    failOn = "project_costing_cost_lines";
    await expect(updateProjectAction(editForm(currentVersion, "quotation"))).resolves.toMatchObject({ ok: false, uncertain: true });
    expect(committed).toEqual([]);
  });
  it("returns a conflict and performs no writes when another editor changed the project", async () => {
    await expect(updateProjectAction(editForm("2026-11-20T04:00:00.000Z"))).resolves.toMatchObject({ ok: false, conflict: true, latestProject: { name: "Dress", quotedAmount: 200 } });
    expect(writes).toEqual([]);
  });
  it("rejects a stale quotation revision without updating the project or quotation", async () => {
    await expect(updateProjectAction(editForm(currentVersion, "quotation", "2026-11-20T03:00:00.000Z")))
      .resolves.toMatchObject({ ok: false, conflict: true, latestCosting: { version: currentCostingVersion } });
    expect(writes).toEqual([]);
  });
  it("uses the stable request ID to detect a retry without creating duplicates", async () => {
    await createProjectAction(form());
    const result = await createProjectAction(form());
    expect(result).toMatchObject({ ok: false, duplicate: true, projectId: "7f89d6f2-f77c-4480-a229-59f369201873" });
    expect(committed.filter((table) => table === "projects")).toHaveLength(1);
  });
  it("rejects a client outside the selected business before inserting", async () => {
    clientFound = false;
    await expect(createProjectAction(form())).resolves.toMatchObject({ ok: false, error: "Klien tidak ditemukan.", uncertain: false });
    expect(committed).toEqual([]);
  });
});
