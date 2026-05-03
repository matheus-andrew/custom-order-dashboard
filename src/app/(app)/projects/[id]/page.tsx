import Link from "next/link";
import { notFound } from "next/navigation";
import { calculateProjectSummary } from "@/domain/project-finance";
import { projectStatusLabels, type ProjectStatus } from "@/domain/project-status";
import {
  expenseCategoryLabels,
  type ExpenseCategory,
  paymentTypeLabels,
  type PaymentType,
} from "@/domain/transaction-types";
import { requireCurrentBusiness } from "@/lib/business-context";
import { formatPercent, formatRupiah } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

type ProjectDetailPageProps = {
  params: Promise<{
    id: string;
  }>;
};

type ProjectDetail = {
  clients: {
    email: string | null;
    name: string;
    phone: string | null;
  } | null;
  deadline_date: string | null;
  estimated_cost_amount: number;
  id: string;
  name: string;
  notes: string | null;
  project_type: string | null;
  quoted_amount: number;
  status: ProjectStatus;
};

type PaymentRow = {
  amount: number;
  id: string;
  notes: string | null;
  paid_at: string;
  payment_method: string | null;
  payment_type: PaymentType;
};

type ExpenseRow = {
  amount: number;
  category: ExpenseCategory;
  id: string;
  notes: string | null;
  paid_to: string | null;
  spent_at: string;
};

function statusTone(status: ProjectStatus) {
  if (status === "completed" || status === "delivered" || status === "ready") {
    return "status-success";
  }

  if (status === "cancelled") {
    return "status-danger";
  }

  return "status-warning";
}

export default async function ProjectDetailPage({
  params,
}: ProjectDetailPageProps) {
  const { id } = await params;
  const business = await requireCurrentBusiness();
  const supabase = await createClient();

  const [
    { data: project, error: projectError },
    { data: payments, error: paymentsError },
    { data: expenses, error: expensesError },
  ] = await Promise.all([
    supabase
      .from("projects")
      .select(
        "id, name, project_type, status, quoted_amount, estimated_cost_amount, deadline_date, notes, clients(name, phone, email)",
      )
      .eq("business_id", business.id)
      .eq("id", id)
      .single<ProjectDetail>(),
    supabase
      .from("payments")
      .select("id, payment_type, amount, payment_method, paid_at, notes")
      .eq("business_id", business.id)
      .eq("project_id", id)
      .order("paid_at", { ascending: false })
      .returns<PaymentRow[]>(),
    supabase
      .from("expenses")
      .select("id, category, amount, paid_to, spent_at, notes")
      .eq("business_id", business.id)
      .eq("project_id", id)
      .order("spent_at", { ascending: false })
      .returns<ExpenseRow[]>(),
  ]);

  const firstError = projectError ?? paymentsError ?? expensesError;
  if (firstError) {
    throw new Error(firstError.message);
  }

  if (!project) {
    notFound();
  }

  const paymentRows = payments ?? [];
  const expenseRows = expenses ?? [];

  const summary = calculateProjectSummary(
    {
      estimatedCostAmount: Number(project.estimated_cost_amount),
      quotedAmount: Number(project.quoted_amount),
    },
    paymentRows.map((payment) => ({
      amount: Number(payment.amount),
      paymentType: payment.payment_type,
    })),
    expenseRows.map((expense) => ({ amount: Number(expense.amount) })),
  );

  const summaryCards = [
    {
      color: "green",
      label: "Pembayaran diterima",
      value: formatRupiah(summary.totalPaymentsReceived),
    },
    {
      color: "red",
      label: "Sisa tagihan",
      value: formatRupiah(summary.balanceDue),
    },
    {
      color: "blue",
      label: "Total pengeluaran",
      value: formatRupiah(summary.totalExpenses),
    },
    {
      color: "violet",
      label: "Profit jika lunas",
      value: formatRupiah(summary.actualProfitIfFullyPaid),
    },
  ];
  const returnToProject = `/projects/${project.id}`;
  const quickPaymentHref = `/payments/new?projectId=${project.id}&returnTo=${encodeURIComponent(returnToProject)}`;
  const quickExpenseHref = `/expenses/new?projectId=${project.id}&returnTo=${encodeURIComponent(returnToProject)}`;

  return (
    <>
      <header className="page-header">
        <div>
          <p className="page-kicker">
            {project.clients?.name ?? "Tanpa nama klien"} /{" "}
            {project.project_type ?? "custom order"}
          </p>
          <h1>{project.name}</h1>
        </div>
        <div className="button-row">
          <Link className="button" href={quickPaymentHref}>
            Catat Pembayaran
          </Link>
          <Link className="button-secondary" href={quickExpenseHref}>
            Catat Pengeluaran
          </Link>
          <Link className="button" href={`/projects/${project.id}/edit`}>
            Edit Proyek
          </Link>
          <Link className="button-secondary" href="/projects">
            Kembali
          </Link>
        </div>
      </header>

      <section className="kpi-grid" aria-label="Ringkasan proyek">
        {summaryCards.map((card) => (
          <article className={`kpi-card kpi-card-${card.color}`} key={card.label}>
            <div className="kpi-label">{card.label}</div>
            <div className="kpi-value">{card.value}</div>
          </article>
        ))}
      </section>

      <section className="content-grid">
        <article className="card">
          <h2>Informasi proyek</h2>
          <div className="list">
            <div className="row">
              <span>Status</span>
              <span className={`status ${statusTone(project.status)}`}>
                {projectStatusLabels[project.status]}
              </span>
            </div>
            <div className="row">
              <span>Harga deal</span>
              <strong>{formatRupiah(project.quoted_amount)}</strong>
            </div>
            <div className="row">
              <span>Estimasi profit</span>
              <strong>{formatRupiah(summary.estimatedProfit)}</strong>
            </div>
            <div className="row">
              <span>Cash position sekarang</span>
              <strong>{formatRupiah(summary.cashPositionNow)}</strong>
            </div>
            <div className="row">
              <span>Margin</span>
              <strong>{formatPercent(summary.marginPercent)}</strong>
            </div>
            <div className="row">
              <span>Deadline</span>
              <strong>
                {project.deadline_date
                  ? new Date(project.deadline_date).toLocaleDateString("id-ID")
                  : "-"}
              </strong>
            </div>
          </div>
        </article>

        <article className="card">
          <h2>Klien</h2>
          <div className="placeholder-panel">
            <strong>{project.clients?.name ?? "-"}</strong>
            <p className="muted">{project.clients?.phone ?? "Nomor belum diisi"}</p>
            <p className="muted">{project.clients?.email ?? "Email belum diisi"}</p>
          </div>
          {project.notes ? <p className="muted">{project.notes}</p> : null}
        </article>
      </section>

      <section className="content-grid">
        <article className="card">
          <div className="section-heading">
            <h2>Riwayat pembayaran</h2>
            <Link className="button-secondary compact-button" href={quickPaymentHref}>
              Catat
            </Link>
          </div>
          {paymentRows.length > 0 ? (
            <div className="list">
              {paymentRows.map((payment) => (
                <div className="row" key={payment.id}>
                  <div>
                    <strong>{paymentTypeLabels[payment.payment_type]}</strong>
                    <p className="muted">
                      {new Date(payment.paid_at).toLocaleDateString("id-ID")} -{" "}
                      {payment.payment_method || "Metode belum diisi"}
                    </p>
                  </div>
                  <strong>{formatRupiah(payment.amount)}</strong>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">Belum ada pembayaran untuk proyek ini.</p>
          )}
        </article>

        <article className="card">
          <div className="section-heading">
            <h2>Riwayat pengeluaran</h2>
            <Link className="button-secondary compact-button" href={quickExpenseHref}>
              Catat
            </Link>
          </div>
          {expenseRows.length > 0 ? (
            <div className="list">
              {expenseRows.map((expense) => (
                <div className="row" key={expense.id}>
                  <div>
                    <strong>{expenseCategoryLabels[expense.category]}</strong>
                    <p className="muted">
                      {new Date(expense.spent_at).toLocaleDateString("id-ID")} -{" "}
                      {expense.paid_to || "Penerima belum diisi"}
                    </p>
                  </div>
                  <strong>{formatRupiah(expense.amount)}</strong>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">Belum ada pengeluaran untuk proyek ini.</p>
          )}
        </article>
      </section>
    </>
  );
}
