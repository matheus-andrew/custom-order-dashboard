import { calculateProjectSummary } from "@/domain/project-finance";
import {
  getProjectHealth,
  projectHealthLabels,
  projectHealthTones,
} from "@/domain/project-health";
import {
  isActiveProjectStatus,
  type ProjectStatus,
} from "@/domain/project-status";
import { requireCurrentBusiness, requireOwner } from "@/lib/business-context";
import { formatRupiah } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  CircleDollarSign,
  WalletCards,
} from "lucide-react";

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
  paid_at: string;
  payment_type: "deposit" | "progress" | "final" | "adjustment" | "refund";
  project_id: string;
};

type ExpenseRow = {
  amount: number;
  project_id: string;
  spent_at: string;
};

type ProjectCostingRow = {
  id: string;
  project_id: string;
};

type SavedMaterialLineRow = {
  costing_id: string;
  line_cost: number;
  saved_at: string | null;
};

function isSameMonth(dateValue: string, now = new Date()) {
  const date = new Date(dateValue);
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth()
  );
}

export default async function DashboardPage() {
  const business = await requireCurrentBusiness();
  requireOwner(business);

  const supabase = await createClient();
  const [{ data: projects, error: projectsError }, { data: payments, error: paymentsError }, { data: expenses, error: expensesError }] =
    await Promise.all([
      supabase
        .from("projects")
        .select(
          "id, name, status, quoted_amount, estimated_cost_amount, deadline_date, clients(name)",
        )
        .eq("business_id", business.id)
        .order("deadline_date", { ascending: true })
        .returns<ProjectRow[]>(),
      supabase
        .from("payments")
        .select("project_id, payment_type, amount, paid_at")
        .eq("business_id", business.id)
        .returns<PaymentRow[]>(),
      supabase
        .from("expenses")
        .select("project_id, amount, spent_at")
        .eq("business_id", business.id)
        .returns<ExpenseRow[]>(),
    ]);

  const firstError = projectsError ?? paymentsError ?? expensesError;
  if (firstError) {
    throw new Error(firstError.message);
  }

  const projectRows = projects ?? [];
  const paymentRows = payments ?? [];
  const expenseRows = expenses ?? [];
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
          .select("costing_id, line_cost, saved_at")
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
      ? [
          {
            amount: Number(line.line_cost),
            project_id: projectId,
            spent_at: line.saved_at ?? new Date().toISOString(),
          },
        ]
      : [];
  });
  const projectExpenseRows = [...expenseRows, ...savedMaterialExpenseRows];

  const summaries = projectRows.map((project) => {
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

    return { health, project, summary };
  });

  const activeSummaries = summaries.filter(({ project }) =>
    isActiveProjectStatus(project.status),
  );

  const moneyReceivedThisMonth = paymentRows
    .filter((payment) => isSameMonth(payment.paid_at))
    .reduce((total, payment) => {
      const amount = Number(payment.amount);
      return payment.payment_type === "refund" ? total - amount : total + amount;
    }, 0);

  const expensesThisMonth = projectExpenseRows
    .filter((expense) => isSameMonth(expense.spent_at))
    .reduce((total, expense) => total + Number(expense.amount), 0);

  const metrics = [
    {
      color: "violet",
      detail: "Termasuk deposit, progress, final, adjustment, dikurangi refund",
      icon: ArrowUpRight,
      label: "Uang diterima bulan ini",
      value: formatRupiah(moneyReceivedThisMonth),
    },
    {
      color: "red",
      detail: "Sisa tagihan dari proyek yang masih aktif",
      icon: CircleDollarSign,
      label: "Sisa tagihan aktif",
      value: formatRupiah(
        activeSummaries.reduce(
          (total, item) => total + Math.max(item.summary.balanceDue, 0),
          0,
        ),
      ),
    },
    {
      color: "blue",
      detail: "Bahan, worker, vendor, transport, packaging, revisi",
      icon: ArrowDownRight,
      label: "Pengeluaran bulan ini",
      value: formatRupiah(expensesThisMonth),
    },
    {
      color: "green",
      detail: "Berdasarkan proyek berstatus selesai",
      icon: WalletCards,
      label: "Laba proyek selesai",
      value: formatRupiah(
        summaries
          .filter(({ project }) => project.status === "completed")
          .reduce((total, item) => total + item.summary.actualProfitIfFullyPaid, 0),
      ),
    },
  ];

  const dueSoon = activeSummaries
    .filter(({ project }) => project.deadline_date)
    .slice(0, 5);
  const overdueProjectCount = summaries.filter(
    ({ health }) => health === "overdue",
  ).length;
  const needsCollectionProjectCount = summaries.filter(
    ({ health }) => health === "needs_collection",
  ).length;
  const overspentProjectCount = summaries.filter(
    ({ health }) => health === "overspent",
  ).length;

  return (
    <>
      <header className="page-header">
        <div>
          <p className="page-kicker">{business.name} / owner dashboard</p>
          <h1>Dasbor cashflow proyek</h1>
        </div>
        <Link className="button" href="/projects/new">
          Proyek Baru
        </Link>
      </header>

      <section className="kpi-grid" aria-label="Ringkasan finansial">
        {metrics.map((metric) => (
          <article
            className={`kpi-card kpi-card-${metric.color}`}
            key={metric.label}
          >
            <span className="kpi-icon">
              <metric.icon aria-hidden size={28} />
            </span>
            <div className="kpi-label">{metric.label}</div>
            <div className="kpi-value">{metric.value}</div>
            <p className="muted">{metric.detail}</p>
          </article>
        ))}
      </section>

      <section className="content-grid">
        <article className="card">
          <h2>Deadline terdekat</h2>
          {dueSoon.length > 0 ? (
            <div className="list">
              {dueSoon.map(({ health, project }) => (
                <div className="row" key={project.id}>
                  <div>
                    <strong>{project.name}</strong>
                    <p className="muted">
                      {project.clients?.name ?? "Tanpa nama klien"} -{" "}
                      {project.deadline_date
                        ? new Date(project.deadline_date).toLocaleDateString(
                            "id-ID",
                          )
                        : ""}
                    </p>
                  </div>
                  <span
                    className={`status status-${projectHealthTones[health]}`}
                  >
                    {projectHealthLabels[health]}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">Belum ada proyek aktif dengan deadline.</p>
          )}
        </article>

        <article className="card">
          <h2>Kesehatan cashflow</h2>
          <div className="finance-stack">
            <div className="finance-tile finance-tile-blue">
              <p>Proyek aktif</p>
              <strong>{activeSummaries.length}</strong>
            </div>
            <div className="finance-tile finance-tile-red">
              <p>Lewat deadline</p>
              <strong>{overdueProjectCount}</strong>
            </div>
            <div className="finance-tile finance-tile-red">
              <p>Biaya melewati harga</p>
              <strong>{overspentProjectCount}</strong>
            </div>
            <div className="finance-tile finance-tile-blue">
              <p>Perlu ditagih</p>
              <strong>{needsCollectionProjectCount}</strong>
            </div>
            <div className="finance-tile finance-tile-green">
              <p>Cash position aktif</p>
              <strong>
                {formatRupiah(
                  activeSummaries.reduce(
                    (total, item) => total + item.summary.cashPositionNow,
                    0,
                  ),
                )}
              </strong>
            </div>
            <div className="finance-tile finance-tile-red">
              <p>Nominal perlu ditagih</p>
              <strong>
                {formatRupiah(
                  activeSummaries.reduce(
                    (total, item) =>
                      total + Math.max(item.summary.balanceDue, 0),
                    0,
                  ),
                )}
              </strong>
            </div>
          </div>
        </article>
      </section>
    </>
  );
}
