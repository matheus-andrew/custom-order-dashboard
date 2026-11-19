import { currentJakartaDate, formatCalendarDate, toCalendarDateKey } from "@/domain/atelier-production";
import { nextProjectAgenda, productionStageProgress, type TrackerAgenda, type TrackerTask } from "@/domain/atelier-project-tracker";
import { calculateProjectSummary } from "@/domain/project-finance";
import {
  getProjectHealth,
  projectHealthLabels,
  projectHealthTones,
} from "@/domain/project-health";
import { projectStatusLabels, type ProjectStatus } from "@/domain/project-status";
import { formatRupiah } from "@/lib/format";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";
import Link from "@/components/app-link";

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

export default async function ProjectsPage() {
  const business = await requireCurrentBusiness();
  const ledger = await createClient();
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
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .returns<ProjectRow[]>(),
    ledger
      .from("payments")
      .select("project_id, payment_type, amount")
      .eq("business_id", business.id)
      .returns<PaymentRow[]>(),
    ledger
      .from("expenses")
      .select("project_id, amount")
      .eq("business_id", business.id)
      .returns<ExpenseRow[]>(),
    ledger
      .from("project_tasks")
      .select("project_id, title, status, work_category, scheduled_dates, start_date, due_date, is_tentative")
      .eq("business_id", business.id)
      .returns<ProjectTaskRow[]>(),
    ledger
      .from("project_timeline_entries")
      .select("project_id, entry_type, title, status, scheduled_at, scheduled_time, is_tentative")
      .eq("business_id", business.id)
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
    .eq("business_id", business.id)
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
          .eq("business_id", business.id)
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

  return (
    <>
      <header className="page-header">
        <div>
          <p className="muted">Alur quote sampai profit aktual</p>
          <h1>Proyek</h1>
        </div>
        <Link className="button" href="/projects/new">
          Proyek Baru
        </Link>
      </header>

      <section className="table-shell">
        {projectSummaries.length > 0 ? (
          <table className="data-table project-tracker-table" aria-label="Progres produksi proyek" role="table">
            <thead>
              <tr>
                <th>Proyek</th>
                <th>Tahap</th>
                <th>Status</th>
                <th>Agenda Berikutnya</th>
              </tr>
            </thead>
            <tbody>
              {projectSummaries.map(({ context, stages, upcoming, health, project }) => (
                <tr key={project.id} role="row">
                  <td>
                    <Link href={`/projects/${project.id}`}>
                      <strong>{project.name}</strong>
                    </Link>
                    {context ? <p className="project-tracker-detail">{context}</p> : null}
                    {project.financial_tracking_enabled ? <p className="project-tracker-detail">Harga deal {formatRupiah(project.quoted_amount)}</p> : null}
                    {project.deadline_date ? <p className="project-tracker-detail">Deadline {formatCalendarDate(toCalendarDateKey(project.deadline_date), { year: "numeric" })}</p> : null}
                  </td>
                  <td>
                    <span className="project-tracker-mobile-label">Tahap</span>
                    {stages.length ? (
                      <ul className="project-tracker-stages">
                        {stages.map(({ name, done, total }) => (
                          <li key={name}>
                            <div><span>{name}</span><span className="muted">{total ? `${done}/${total}` : "—"}</span></div>
                            <progress aria-label={name} max={total || 1} value={done} />
                          </li>
                        ))}
                      </ul>
                    ) : <span className="muted">Belum ada checklist</span>}
                  </td>
                  <td>
                    <span className="project-tracker-mobile-label">Status</span>
                    <div className="project-tracker-status">
                      <span className={`status ${project.financial_tracking_enabled ? "status-warning" : "status-info"}`}>{project.financial_tracking_enabled ? projectStatusLabels[project.status] : project.atelier_status ?? "Operasional"}</span>
                      {health ? <span className={`status status-${projectHealthTones[health]}`}>{projectHealthLabels[health]}</span> : null}
                    </div>
                  </td>
                  <td>
                    <span className="project-tracker-mobile-label">Agenda Berikutnya</span>
                    {upcoming ? (
                      <div className="project-tracker-agenda">
                        <time dateTime={upcoming.date}>{formatCalendarDate(upcoming.date)}{upcoming.time ? ` · ${upcoming.time.slice(0, 5)} WIB` : ""}</time>
                        <span>{upcoming.title}{upcoming.tentative ? " · Tentatif" : ""}</span>
                      </div>
                    ) : <span className="muted">Belum ada agenda</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty-state">
            <h2>Belum ada proyek</h2>
            <p className="muted">
              Buat proyek pertama setelah klien dibuat. Profit summary akan
              dihitung dari payment dan expense yang melekat ke proyek.
            </p>
          </div>
        )}
      </section>
    </>
  );
}
