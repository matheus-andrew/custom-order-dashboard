import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultProjectTasksAction } from "./actions";
import { getLedgerAccess } from "@/lib/neon/server";
import { withProfileTransaction } from "@/lib/neon/database";
import { requireCurrentBusiness } from "@/lib/business-context";
import { defaultProjectTasks } from "@/domain/atelier-workflow";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(`REDIRECT:${path}`); } }));
vi.mock("@/lib/neon/server", () => ({ getLedgerAccess: vi.fn() }));
vi.mock("@/lib/neon/database", () => ({ withProfileTransaction: vi.fn() }));
vi.mock("@/lib/business-context", () => ({ requireCurrentBusiness: vi.fn() }));

const business = { id: "business-a", name: "Atelier", currency: "IDR", photo: null, userName: null, role: "owner" } as const;
const projectId = "955ca238-0db9-4715-a1b8-6801c3f4653a";
function form() { const data = new FormData(); data.set("projectId", projectId); return data; }

describe("default project task seeding", () => {
  let taskCount: number;
  let projectExists: boolean;
  let lockCalls: number;
  beforeEach(() => {
    vi.clearAllMocks(); taskCount = 0; projectExists = true; lockCalls = 0;
    vi.mocked(requireCurrentBusiness).mockResolvedValue(business);
    vi.mocked(getLedgerAccess).mockResolvedValue({ profileId: "profile-a", ledger: {} } as Awaited<ReturnType<typeof getLedgerAccess>>);
    vi.mocked(withProfileTransaction).mockImplementation(async (_profile, work) => {
      let inserted = 0;
      const database = { query: async (sql: string) => {
        if (sql.includes("pg_advisory_xact_lock")) { lockCalls += 1; return { rows: [] }; }
        if (sql.includes("select id from public.projects")) return { rows: projectExists ? [{ id: projectId }] : [] };
        if (sql.includes("select count(*)::int")) return { rows: [{ total: taskCount }] };
        if (sql.includes("insert into public.project_tasks")) { inserted += 1; return { rows: [] }; }
        return { rows: [] };
      } };
      const result = await work(database as never);
      taskCount += inserted;
      return result;
    });
  });
  it("locks the project seed and creates defaults only once across retries", async () => {
    await expect(createDefaultProjectTasksAction(form())).rejects.toThrow(`REDIRECT:/projects/${projectId}`);
    await expect(createDefaultProjectTasksAction(form())).rejects.toThrow(`REDIRECT:/projects/${projectId}`);
    expect(lockCalls).toBe(2);
    expect(taskCount).toBe(defaultProjectTasks.length);
  });
  it("does not seed a project outside the selected business", async () => {
    projectExists = false;
    await expect(createDefaultProjectTasksAction(form())).rejects.toThrow("Proyek%20tidak%20ditemukan");
    expect(taskCount).toBe(0);
  });
});
