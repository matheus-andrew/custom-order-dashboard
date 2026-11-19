import Link from "@/components/app-link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CircleDollarSign,
  Trophy,
} from "lucide-react";
import { buildBusinessReport } from "@/domain/business-reports";
import { projectStatusLabels, type ProjectStatus } from "@/domain/project-status";
import { requireCurrentBusiness, requireOwner } from "@/lib/business-context";
import { formatPercent, formatRupiah } from "@/lib/format";
import { createClient } from "@/lib/neon/server";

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

function monthLabel(date = new Date()) {
  return date.toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
  });
}

export default async function ReportsPage() {
  const business = await requireCurrentBusiness();
  requireOwner(business);

  const ledger = await createClient();
  const [
    { data: projects, error: projectsError },
    { data: payments, error: paymentsError },
    { data: expenses, error: expensesError },
  ] = await Promise.all([
    ledger
      .from("projects")
      .select(
        "id, name, status, quoted_amount, estimated_cost_amount, deadline_date, clients(name)",
      )
      .eq("business_id", business.id)
      .eq("financial_tracking_enabled", true)
      .order("created_at", { ascending: false })
      .returns<ProjectRow[]>(),
    ledger
      .from("payments")
      .select("project_id, payment_type, amount, paid_at")
      .eq("business_id", business.id)
      .returns<PaymentRow[]>(),
    ledger
      .from("expenses")
      .select("project_id, amount, spent_at")
      .eq("business_id", business.id)
      .returns<ExpenseRow[]>(),
  ]);

  const firstError = projectsError ?? paymentsError ?? expensesError;
  if (firstError) {
    throw new Error(firstError.message);
  }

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
          .select("costing_id, line_cost, saved_at")
          .eq("business_id", business.id)
          .eq("status", "saved")
          .in("costing_id", costingIds)
          .returns<SavedMaterialLineRow[]>()
      : { data: [] as SavedMaterialLineRow[], error: null };

  if (savedMaterialLinesError) {
    throw new Error(savedMaterialLinesError.message);
  }

  const savedMaterialExpenses = (savedMaterialLines ?? []).flatMap((line) => {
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

  const report = buildBusinessReport(
    (projects ?? []).map((project) => ({
      clientName: project.clients?.name ?? null,
      deadlineDate: project.deadline_date,
      estimatedCostAmount: Number(project.estimated_cost_amount),
      id: project.id,
      name: project.name,
      quotedAmount: Number(project.quoted_amount),
      status: project.status,
    })),
    (payments ?? []).map((payment) => ({
      amount: Number(payment.amount),
      paidAt: payment.paid_at,
      paymentType: payment.payment_type,
      projectId: payment.project_id,
    })),
    [
      ...(expenses ?? []).map((expense) => ({
        amount: Number(expense.amount),
        projectId: expense.project_id,
        spentAt: expense.spent_at,
      })),
      ...savedMaterialExpenses.map((expense) => ({
        amount: expense.amount,
        projectId: expense.project_id,
        spentAt: expense.spent_at,
      })),
    ],
  );

  const reportMonth = monthLabel();
  const metrics = [
    {
      color: "red",
      detail: "Sisa invoice dari proyek yang belum selesai atau belum batal.",
      icon: CircleDollarSign,
      label: "Tagihan aktif",
      value: formatRupiah(report.totalActiveBalanceDue),
    },
    {
      color: "green",
      detail: `Deposit, progress, final, adjustment, dikurangi refund di ${reportMonth}.`,
      icon: ArrowUpRight,
      label: "Kas masuk aktif",
      value: formatRupiah(report.cashReceivedThisMonthInActiveProjects),
    },
    {
      color: "blue",
      detail: `Biaya proyek aktif yang keluar di ${reportMonth}.`,
      icon: ArrowDownRight,
      label: "Biaya aktif",
      value: formatRupiah(report.expensesThisMonthInActiveProjects),
    },
    {
      color: "violet",
      detail: "Akumulasi profit dari proyek berstatus selesai.",
      icon: Trophy,
      label: "Profit selesai",
      value: formatRupiah(report.completedProfit),
    },
  ];

  return (
    <>
      <header className="page-header">
        <div>
          <p className="page-kicker">{business.name} / owner-only</p>
          <h1>Laporan cashflow</h1>
        </div>
      </header>

      <section className="kpi-grid" aria-label="Laporan finansial owner">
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
          <h2>Proyek selesai paling profitable</h2>
          {report.mostProfitableCompletedProject ? (
            <div className="finance-stack">
              <Link
                className="finance-tile finance-tile-green"
                href={`/projects/${report.mostProfitableCompletedProject.id}`}
              >
                <p>
                  {report.mostProfitableCompletedProject.clientName ??
                    "Tanpa nama klien"}
                </p>
                <strong>{report.mostProfitableCompletedProject.name}</strong>
              </Link>
              <div className="list">
                <div className="row">
                  <span>Profit aktual jika lunas</span>
                  <strong>
                    {formatRupiah(
                      report.mostProfitableCompletedProject.summary
                        .actualProfitIfFullyPaid,
                    )}
                  </strong>
                </div>
                <div className="row">
                  <span>Margin</span>
                  <strong>
                    {formatPercent(
                      report.mostProfitableCompletedProject.summary.marginPercent,
                    )}
                  </strong>
                </div>
              </div>
            </div>
          ) : (
            <p className="muted">
              Belum ada proyek berstatus selesai. Ubah status proyek menjadi
              Selesai setelah semua pekerjaan beres.
            </p>
          )}
        </article>

        <article className="card">
          <h2>Kas di pekerjaan aktif</h2>
          <div className="finance-stack">
            <div className="finance-tile finance-tile-blue">
              <p>Proyek aktif</p>
              <strong>{report.activeProjectCount}</strong>
            </div>
            <div className="finance-tile finance-tile-green">
              <p>Cash position aktif</p>
              <strong>{formatRupiah(report.activeCashPosition)}</strong>
            </div>
            <div className="finance-tile finance-tile-red">
              <p>Masih perlu ditagih</p>
              <strong>{formatRupiah(report.totalActiveBalanceDue)}</strong>
            </div>
          </div>
        </article>
      </section>

      <section className="content-grid">
        <article className="card">
          <h2>Tagihan perlu dikejar</h2>
          {report.activeProjectsWithBalance.length > 0 ? (
            <div className="list">
              {report.activeProjectsWithBalance.slice(0, 6).map((project) => (
                <Link className="row" href={`/projects/${project.id}`} key={project.id}>
                  <div>
                    <strong>{project.name}</strong>
                    <p className="muted">
                      {project.clientName ?? "Tanpa nama klien"} -{" "}
                      {projectStatusLabels[project.status]}
                    </p>
                  </div>
                  <strong>{formatRupiah(project.summary.balanceDue)}</strong>
                </Link>
              ))}
            </div>
          ) : (
            <p className="muted">
              Tidak ada sisa tagihan dari proyek aktif saat ini.
            </p>
          )}
        </article>

        <article className="card">
          <h2>Risiko rugi</h2>
          {report.overspentProjects.length > 0 ? (
            <div className="list">
              {report.overspentProjects.slice(0, 5).map((project) => (
                <Link className="row" href={`/projects/${project.id}`} key={project.id}>
                  <div>
                    <strong>{project.name}</strong>
                    <p className="muted">
                      {project.clientName ?? "Tanpa nama klien"} - biaya sudah
                      melewati harga deal
                    </p>
                  </div>
                  <span className="status status-danger">
                    {formatRupiah(project.summary.actualProfitIfFullyPaid)}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="placeholder-panel">
              <AlertTriangle aria-hidden size={24} />
              <p className="muted">
                Belum ada proyek yang biaya aktualnya melewati harga deal.
              </p>
            </div>
          )}
        </article>
      </section>
    </>
  );
}
