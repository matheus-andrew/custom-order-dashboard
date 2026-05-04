import { calculateChecklistProgress, type ProjectTaskStatus } from "@/domain/atelier-workflow";
import { calculateProjectSummary } from "@/domain/project-finance";
import {
  getProjectHealth,
  projectHealthLabels,
  projectHealthTones,
} from "@/domain/project-health";
import { projectStatusLabels, type ProjectStatus } from "@/domain/project-status";
import { formatRupiah } from "@/lib/format";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

type ProjectRow = {
  clients: { name: string } | null;
  deadline_date: string | null;
  estimated_cost_amount: number;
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

type ProjectTaskRow = {
  project_id: string;
  status: ProjectTaskStatus;
};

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
  const supabase = await createClient();
  const [
    { data: projects, error: projectsError },
    { data: payments, error: paymentsError },
    { data: expenses, error: expensesError },
    { data: projectTasks, error: tasksError },
  ] = await Promise.all([
    supabase
      .from("projects")
      .select(
        "id, name, status, quoted_amount, estimated_cost_amount, deadline_date, clients(name)",
      )
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .returns<ProjectRow[]>(),
    supabase
      .from("payments")
      .select("project_id, payment_type, amount")
      .eq("business_id", business.id)
      .returns<PaymentRow[]>(),
    supabase
      .from("expenses")
      .select("project_id, amount")
      .eq("business_id", business.id)
      .returns<ExpenseRow[]>(),
    supabase
      .from("project_tasks")
      .select("project_id, status")
      .eq("business_id", business.id)
      .returns<ProjectTaskRow[]>(),
  ]);

  const firstError = projectsError ?? paymentsError ?? expensesError ?? tasksError;
  if (firstError) {
    throw new Error(firstError.message);
  }

  const projectRows = projects ?? [];
  const paymentRows = payments ?? [];
  const expenseRows = expenses ?? [];
  const taskRows = projectTasks ?? [];
  const { data: projectCostings, error: projectCostingsError } = await supabase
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
      ? await supabase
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

  const projectSummaries = projectRows.map((project) => {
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

    const checklist = calculateChecklistProgress(
      taskRows.filter((task) => task.project_id === project.id),
    );

    return { checklist, health, project };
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
          <table className="data-table">
            <thead>
              <tr>
                <th>Proyek</th>
                <th>Klien</th>
                <th>Status</th>
                <th>Kesehatan</th>
                <th>Produksi</th>
                <th>Harga Deal</th>
                <th>Deadline</th>
              </tr>
            </thead>
            <tbody>
              {projectSummaries.map(({ checklist, health, project }) => (
                <tr key={project.id}>
                  <td>
                    <Link href={`/projects/${project.id}`}>
                      <strong>{project.name}</strong>
                    </Link>
                  </td>
                  <td>{project.clients?.name ?? "-"}</td>
                  <td>
                    <span className="status status-warning">
                      {projectStatusLabels[project.status]}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`status status-${projectHealthTones[health]}`}
                    >
                      {projectHealthLabels[health]}
                    </span>
                  </td>
                  <td>
                    {checklist.total > 0
                      ? `${checklist.done}/${checklist.total} (${checklist.percent}%)`
                      : "Belum ada checklist"}
                  </td>
                  <td>{formatRupiah(project.quoted_amount)}</td>
                  <td>
                    {project.deadline_date
                      ? new Date(project.deadline_date).toLocaleDateString("id-ID")
                      : "-"}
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
