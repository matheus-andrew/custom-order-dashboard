import "server-only";
import { currentJakartaDate } from "@/domain/atelier-production";
import { nextProjectAgenda, productionStageProgress, type TrackerAgenda, type TrackerTask } from "@/domain/atelier-project-tracker";
import { calculateProjectSummary } from "@/domain/project-finance";
import { getProjectHealth } from "@/domain/project-health";
import type { ProjectStatus } from "@/domain/project-status";
import type { createClient } from "@/lib/neon/server";

type ProjectRow = {
  atelier_group: string | null;
  atelier_status: string | null;
  atelier_type: string | null;
  atelier_workflow: string | null;
  clients: { name: string } | null;
  deadline_date: string | null;
  estimated_cost_amount: number;
  financial_tracking_enabled: boolean;
  id: string;
  name: string;
  quoted_amount: number;
  status: ProjectStatus;
};

type PaymentRow = {
  amount: number;
  payment_type: "deposit" | "progress" | "final" | "adjustment" | "refund";
  project_id: string;
};

type ExpenseRow = {
  amount: number;
  project_id: string;
};

type ProjectTaskRow = TrackerTask & { project_id: string };
type ProjectAgendaRow = TrackerAgenda & { project_id: string };

type ProjectCostingRow = {
  id: string;
  project_id: string;
};

type SavedMaterialLineRow = {
  costing_id: string;
  line_cost: number;
};

export async function readProjectList(businessId: string, ledger: Awaited<ReturnType<typeof createClient>>) {
  const [
    { data: projects, error: projectsError },
    { data: payments, error: paymentsError },
    { data: expenses, error: expensesError },
    { data: projectTasks, error: tasksError },
    { data: projectAgenda, error: agendaError },
  ] = await Promise.all([
    ledger
      .from("projects")
      .select(
        "id, name, status, quoted_amount, estimated_cost_amount, deadline_date, clients(name), financial_tracking_enabled, atelier_group, atelier_status, atelier_type, atelier_workflow",
      )
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .returns<ProjectRow[]>(),
    ledger
      .from("payments")
      .select("project_id, payment_type, amount")
      .eq("business_id", businessId)
      .returns<PaymentRow[]>(),
    ledger
      .from("expenses")
      .select("project_id, amount")
      .eq("business_id", businessId)
      .returns<ExpenseRow[]>(),
    ledger
      .from("project_tasks")
      .select("project_id, title, status, work_category, scheduled_dates, start_date, due_date, is_tentative")
      .eq("business_id", businessId)
      .returns<ProjectTaskRow[]>(),
    ledger
      .from("project_timeline_entries")
      .select("project_id, entry_type, title, status, scheduled_at, scheduled_time, is_tentative")
      .eq("business_id", businessId)
      .eq("status", "scheduled")
      .returns<ProjectAgendaRow[]>(),
  ]);

  const firstError = projectsError ?? paymentsError ?? expensesError ?? tasksError ?? agendaError;
  if (firstError) {
    throw new Error(firstError.message);
  }

  const projectRows = projects ?? [];
  const paymentRows = payments ?? [];
  const expenseRows = expenses ?? [];
  const taskRows = projectTasks ?? [];
  const { data: projectCostings, error: projectCostingsError } = await ledger
    .from("project_costings")
    .select("id, project_id")
    .eq("business_id", businessId)
    .is("archived_at", null)
    .returns<ProjectCostingRow[]>();

  if (projectCostingsError) {
    throw new Error(projectCostingsError.message);
  }

  const costingProjectById = new Map(
    (projectCostings ?? []).map((costing) => [costing.id, costing.project_id]),
  );
  const costingIds = [...costingProjectById.keys()];
  const { data: savedMaterialLines, error: savedMaterialLinesError } =
    costingIds.length > 0
      ? await ledger
          .from("project_costing_material_lines")
          .select("costing_id, line_cost")
          .eq("business_id", businessId)
          .eq("status", "saved")
          .in("costing_id", costingIds)
          .returns<SavedMaterialLineRow[]>()
      : { data: [] as SavedMaterialLineRow[], error: null };

  if (savedMaterialLinesError) {
    throw new Error(savedMaterialLinesError.message);
  }

  const savedMaterialExpenseRows = (savedMaterialLines ?? []).flatMap((line) => {
    const projectId = costingProjectById.get(line.costing_id);

    return projectId
      ? [{ amount: Number(line.line_cost), project_id: projectId }]
      : [];
  });
  const projectExpenseRows = [...expenseRows, ...savedMaterialExpenseRows];
  const today = currentJakartaDate();
  const agendaRows = projectAgenda ?? [];

  const projectSummaries = projectRows.map((project) => {
    const context = [project.clients?.name, project.atelier_group, project.atelier_type].filter(Boolean).join(" · ");
    const tasks = taskRows.filter((task) => task.project_id === project.id);
    const stages = productionStageProgress(tasks, project.atelier_type, project.atelier_workflow);
    const upcoming = nextProjectAgenda(tasks, agendaRows.filter((entry) => entry.project_id === project.id), today);
    if (!project.financial_tracking_enabled) {
      return { context, stages, upcoming, health: null, project };
    }
    const summary = calculateProjectSummary(
      {
        estimatedCostAmount: Number(project.estimated_cost_amount),
        quotedAmount: Number(project.quoted_amount),
      },
      paymentRows
        .filter((payment) => payment.project_id === project.id)
        .map((payment) => ({
          amount: Number(payment.amount),
          paymentType: payment.payment_type,
        })),
      projectExpenseRows
        .filter((expense) => expense.project_id === project.id)
        .map((expense) => ({ amount: Number(expense.amount) })),
    );
    const health = getProjectHealth({
      deadlineDate: project.deadline_date,
      quotedAmount: Number(project.quoted_amount),
      status: project.status,
      summary,
    });

    return { context, stages, upcoming, health, project };
  });

  return projectSummaries;
}

export type ProjectListSnapshot = Awaited<ReturnType<typeof readProjectList>>;
