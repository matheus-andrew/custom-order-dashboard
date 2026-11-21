import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDecisionAction, createMaterialNeedAction, createProjectQualityCheckAction, updateAtelierProjectDetailsAction, updateAtelierProjectStatusAction, updateCalendarTaskDetailsAction, updateDecisionStatusAction, updateMaterialNeedStatusAction, updateProjectQualityCheckAction } from "./actions";
import { createClient } from "@/lib/neon/server";
import { requireCurrentBusiness } from "@/lib/business-context";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/neon/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/business-context", () => ({ requireCurrentBusiness: vi.fn() }));

const projectId = "955ca238-0db9-4715-a1b8-6801c3f4653a";
const decisionId = "28e086a3-4f9f-4b52-a3a7-c900929ab7eb";
const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;

function makeForm(values: Record<string, string>) {
  const form = new FormData();
  for (const [name, value] of Object.entries(values)) form.set(name, value);
  return form;
}

function fixture() {
  type Row = Record<string, unknown>;
  const rows: Record<string, Row[]> = { projects: [{ id: projectId, business_id: business.id, financial_tracking_enabled: false, updated_at: "project-1", name: "Original", atelier_status: "Planning" }], project_decisions: [], project_tasks: [], project_material_needs: [], project_quality_checks: [] };
  let revision = 0;
  const from = (table: string) => {
    const filters = new Map<string, unknown>();
    let operation: "select" | "update" = "select";
    let changes: Row = {};
    let selectedColumns: string[] | null = null;
    const matching = () => rows[table].filter((row) => [...filters].every(([key, value]) => row[key] === value));
    const projectRow = (row: Row) => selectedColumns ? Object.fromEntries(selectedColumns.map((column) => [column, row[column]])) : { ...row };
    const query = {
      select: (columns = "*") => { selectedColumns = columns === "*" ? null : columns.split(",").map((column) => column.trim()); return query; },
      eq: (key: string, value: unknown) => { filters.set(key, value); return query; },
      order: () => query,
      limit: () => query,
      returns: async () => ({ data: matching().sort((a, b) => Number(b.sort_order) - Number(a.sort_order)).slice(0, 1).map(projectRow), error: null }),
      update: (values: Row) => { operation = "update"; changes = values; return query; },
      maybeSingle: async () => {
        const row = matching()[0];
        if (!row) return { data: null, error: null };
        if (operation === "update") Object.assign(row, changes, { updated_at: `revision-${++revision}` });
        return { data: projectRow(row), error: null };
      },
      insert: async (row: Row) => {
        if (rows[table].some((item) => item.id === row.id)) return { data: null, error: { message: "duplicate" } };
        rows[table].push({ ...(table === "project_quality_checks" ? { status: "pending" } : {}), ...row, updated_at: `revision-${++revision}` });
        return { data: null, error: null };
      },
    };
    return query;
  };
  return { rows, ledger: { from } };
}

describe("decision actions", () => {
  let data: ReturnType<typeof fixture>;
  beforeEach(() => {
    vi.clearAllMocks();
    data = fixture();
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    vi.mocked(createClient).mockResolvedValue(data.ledger as unknown as Awaited<ReturnType<typeof createClient>>);
  });

  it("retries the same submitted decision without creating a duplicate", async () => {
    const form = makeForm({ projectId, requestId: decisionId, title: "Choose fabric", status: "needs_checking" });
    expect(await createDecisionAction(form)).toEqual({ ok: true });
    expect(await createDecisionAction(form)).toEqual({ ok: true });
    expect(data.rows.project_decisions).toHaveLength(1);
    form.set("title", "A different draft");
    expect((await createDecisionAction(form)).ok).toBe(false);
    expect(data.rows.project_decisions).toHaveLength(1);
  });

  it("rejects a stale edit without overwriting the first editor's choice", async () => {
    await createDecisionAction(makeForm({ projectId, requestId: decisionId, title: "Choose fabric", status: "needs_checking" }));
    const first = makeForm({ projectId, decisionId, updatedAt: "revision-1", status: "approved" });
    const second = makeForm({ projectId, decisionId, updatedAt: "revision-1", status: "cancelled" });
    expect(await updateDecisionStatusAction(first)).toMatchObject({ ok: true, updatedAt: "revision-2" });
    expect(await updateDecisionStatusAction(second)).toMatchObject({ ok: false, conflict: true, currentStatus: "approved", updatedAt: "revision-2" });
    expect(data.rows.project_decisions[0].status).toBe("approved");
  });

  it("does not reveal or modify a decision belonging to another business", async () => {
    data.rows.project_decisions.push({ id: decisionId, business_id: "business-b", project_id: projectId, status: "approved", updated_at: "revision-1" });
    const result = await updateDecisionStatusAction(makeForm({ projectId, decisionId, updatedAt: "revision-1", status: "cancelled" }));
    expect(result).toMatchObject({ ok: false, conflict: true });
    expect(result.currentStatus).toBeUndefined();
    expect(data.rows.project_decisions[0].status).toBe("approved");
  });
});

describe("quality checks", () => {
  let data: ReturnType<typeof fixture>;
  beforeEach(() => {
    vi.clearAllMocks(); data = fixture();
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    vi.mocked(createClient).mockResolvedValue(data.ledger as unknown as Awaited<ReturnType<typeof createClient>>);
  });
  it("safely retries the same check and rejects a changed draft", async () => {
    const draft = makeForm({ projectId, requestId: decisionId, title: "Check seams", notes: "test" });
    const firstSave = await createProjectQualityCheckAction(draft);
    expect(firstSave).toMatchObject({ ok: true, qualityCheck: { id: decisionId, title: "Check seams", notes: "test", sort_order: 1, status: "pending", updated_at: "revision-1" } });
    expect(await createProjectQualityCheckAction(draft)).toEqual(firstSave);
    draft.set("title", "Different check");
    expect(await createProjectQualityCheckAction(draft)).toMatchObject({ ok: false });
    expect(data.rows.project_quality_checks).toHaveLength(1);
  });
  it("rejects stale status changes and preserves the newer status", async () => {
    data.rows.project_quality_checks.push({ id: decisionId, business_id: business.id, project_id: projectId, status: "pending", updated_at: "old" });
    expect(await updateProjectQualityCheckAction(makeForm({ projectId, qualityCheckId: decisionId, status: "passed", updatedAt: "old" }))).toMatchObject({ ok: true, updatedAt: "revision-1" });
    expect(await updateProjectQualityCheckAction(makeForm({ projectId, qualityCheckId: decisionId, status: "failed", updatedAt: "old" }))).toMatchObject({ ok: false, conflict: true, currentStatus: "passed" });
    expect(data.rows.project_quality_checks[0].status).toBe("passed");
  });
  it("does not expose or modify another business's check", async () => {
    data.rows.project_quality_checks.push({ id: decisionId, business_id: "other", project_id: projectId, status: "pending", updated_at: "old" });
    const result = await updateProjectQualityCheckAction(makeForm({ projectId, qualityCheckId: decisionId, status: "passed", updatedAt: "old" }));
    expect(result).toMatchObject({ ok: false, conflict: true });
    expect(result.currentStatus).toBeUndefined();
    expect(data.rows.project_quality_checks[0].status).toBe("pending");
  });
  it("uses the largest existing sort order for the next check", async () => {
    data.rows.project_quality_checks.push({ id: "existing", business_id: business.id, project_id: projectId, sort_order: 7 });
    expect(await createProjectQualityCheckAction(makeForm({ projectId, requestId: decisionId, title: "Check seams" }))).toMatchObject({ ok: true });
    expect(data.rows.project_quality_checks[1].sort_order).toBe(8);
  });
});

describe("material need status", () => {
  let data: ReturnType<typeof fixture>;
  beforeEach(() => {
    vi.clearAllMocks();
    data = fixture();
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    vi.mocked(createClient).mockResolvedValue(data.ledger as unknown as Awaited<ReturnType<typeof createClient>>);
  });

  it("makes an identical creation retry safe and rejects a different draft", async () => {
    const form = makeForm({ projectId, requestId: decisionId, name: "Ivory lace", quantity: "2.5", status: "planned" });
    expect(await createMaterialNeedAction(form)).toMatchObject({ ok: true });
    expect(await createMaterialNeedAction(form)).toMatchObject({ ok: true });
    form.set("quantity", "3");
    expect(await createMaterialNeedAction(form)).toMatchObject({ ok: false });
    expect(data.rows.project_material_needs).toHaveLength(1);
  });

  it("rejects a stale update and preserves the confirmed status", async () => {
    data.rows.project_material_needs.push({ id: decisionId, business_id: business.id, project_id: projectId, status: "planned", updated_at: "old" });
    const first = makeForm({ projectId, needId: decisionId, status: "ordered", updatedAt: "old" });
    const stale = makeForm({ projectId, needId: decisionId, status: "ready", updatedAt: "old" });
    expect(await updateMaterialNeedStatusAction(first)).toMatchObject({ ok: true, updatedAt: "revision-1" });
    expect(await updateMaterialNeedStatusAction(stale)).toMatchObject({ ok: false, conflict: true, updatedAt: "revision-1", currentStatus: "ordered" });
    expect(data.rows.project_material_needs[0].status).toBe("ordered");
  });

  it("does not disclose or change another business's material need", async () => {
    data.rows.project_material_needs.push({ id: decisionId, business_id: "other", project_id: projectId, status: "planned", updated_at: "old" });
    const result = await updateMaterialNeedStatusAction(makeForm({ projectId, needId: decisionId, status: "ordered", updatedAt: "old" }));
    expect(result).toMatchObject({ ok: false, conflict: true });
    expect(result.currentStatus).toBeUndefined();
    expect(data.rows.project_material_needs[0].status).toBe("planned");
  });
});

describe("operational project edits", () => {
  let data: ReturnType<typeof fixture>;
  beforeEach(() => {
    vi.clearAllMocks();
    data = fixture();
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    vi.mocked(createClient).mockResolvedValue(data.ledger as unknown as Awaited<ReturnType<typeof createClient>>);
  });

  it("rejects a stale detail edit after another editor updates the project", async () => {
    const status = makeForm({ projectId, updatedAt: "project-1", status: "In Progress" });
    const detail = makeForm({ projectId, updatedAt: "project-1", name: "Changed name" });
    expect(await updateAtelierProjectStatusAction(status)).toMatchObject({ ok: true, updatedAt: "revision-1" });
    expect(await updateAtelierProjectDetailsAction(detail)).toMatchObject({ ok: false, conflict: true, updatedAt: "revision-1" });
    expect(data.rows.projects[0]).toMatchObject({ name: "Original", atelier_status: "In Progress" });
    detail.set("updatedAt", "revision-1");
    expect(await updateAtelierProjectDetailsAction(detail)).toMatchObject({ ok: true, updatedAt: "revision-2" });
    expect(data.rows.projects[0].name).toBe("Changed name");
  });

  it("rejects a stale task edit and keeps the first editor's work", async () => {
    data.rows.project_tasks.push({ id: decisionId, project_id: projectId, business_id: business.id, title: "Original task", atelier_status: "Planning", updated_at: "task-1", scheduled_dates: [] });
    const first = makeForm({ projectId, taskId: decisionId, updatedAt: "task-1", title: "First edit", status: "In Progress" });
    const stale = makeForm({ projectId, taskId: decisionId, updatedAt: "task-1", title: "Stale edit", status: "Planning" });
    expect(await updateCalendarTaskDetailsAction(first)).toMatchObject({ ok: true, updatedAt: "revision-1" });
    expect(await updateCalendarTaskDetailsAction(stale)).toMatchObject({ ok: false, conflict: true, updatedAt: "revision-1", current: { title: "First edit" } });
    expect(data.rows.project_tasks[0].title).toBe("First edit");
  });

  it("rejects invalid work dates without updating a task", async () => {
    data.rows.project_tasks.push({ id: decisionId, project_id: projectId, business_id: business.id, title: "Original task", updated_at: "task-1" });
    const draft = makeForm({ projectId, taskId: decisionId, updatedAt: "task-1", title: "Changed", status: "Planning", workDates: "2026-99-99" });
    expect((await updateCalendarTaskDetailsAction(draft)).ok).toBe(false);
    expect(data.rows.project_tasks[0].title).toBe("Original task");
  });
});
