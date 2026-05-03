import Link from "next/link";
import { notFound } from "next/navigation";
import { calculateProjectSummary } from "@/domain/project-finance";
import {
  isActiveProjectStatus,
  projectStatusLabels,
  type ProjectStatus,
} from "@/domain/project-status";
import { requireCurrentBusiness } from "@/lib/business-context";
import { formatRupiah } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

type ClientDetailPageProps = {
  params: Promise<{
    id: string;
  }>;
};

type ClientDetail = {
  created_at: string;
  email: string | null;
  id: string;
  name: string;
  notes: string | null;
  phone: string | null;
};

type ProjectRow = {
  deadline_date: string | null;
  estimated_cost_amount: number;
  id: string;
  name: string;
  project_type: string | null;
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

function statusTone(status: ProjectStatus) {
  if (status === "completed" || status === "delivered" || status === "ready") {
    return "status-success";
  }

  if (status === "cancelled") {
    return "status-danger";
  }

  return "status-warning";
}

export default async function ClientDetailPage({
  params,
}: ClientDetailPageProps) {
  const { id } = await params;
  const business = await requireCurrentBusiness();
  const supabase = await createClient();

  const [
    { data: client, error: clientError },
    { data: projects, error: projectsError },
    { data: payments, error: paymentsError },
    { data: expenses, error: expensesError },
  ] = await Promise.all([
    supabase
      .from("clients")
      .select("id, name, phone, email, notes, created_at")
      .eq("business_id", business.id)
      .eq("id", id)
      .single<ClientDetail>(),
    supabase
      .from("projects")
      .select(
        "id, name, project_type, status, quoted_amount, estimated_cost_amount, deadline_date",
      )
      .eq("business_id", business.id)
      .eq("client_id", id)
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
  ]);

  const firstError = clientError ?? projectsError ?? paymentsError ?? expensesError;
  if (firstError) {
    throw new Error(firstError.message);
  }

  if (!client) {
    notFound();
  }

  const projectRows = projects ?? [];
  const paymentRows = payments ?? [];
  const expenseRows = expenses ?? [];

  const projectSummaries = projectRows.map((project) => ({
    project,
    summary: calculateProjectSummary(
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
      expenseRows
        .filter((expense) => expense.project_id === project.id)
        .map((expense) => ({ amount: Number(expense.amount) })),
    ),
  }));

  const totalOrderValue = projectRows.reduce(
    (total, project) => total + Number(project.quoted_amount),
    0,
  );
  const totalBalanceDue = projectSummaries.reduce(
    (total, item) => total + Math.max(item.summary.balanceDue, 0),
    0,
  );
  const activeProjectCount = projectRows.filter((project) =>
    isActiveProjectStatus(project.status),
  ).length;
  const totalActualProfit = projectSummaries.reduce(
    (total, item) => total + item.summary.actualProfitIfFullyPaid,
    0,
  );

  const metrics = [
    {
      color: "violet",
      label: "Total nilai order",
      value: formatRupiah(totalOrderValue),
    },
    {
      color: "red",
      label: "Sisa tagihan",
      value: formatRupiah(totalBalanceDue),
    },
    {
      color: "blue",
      label: "Proyek aktif",
      value: String(activeProjectCount),
    },
    {
      color: "green",
      label: "Profit jika lunas",
      value: formatRupiah(totalActualProfit),
    },
  ];

  return (
    <>
      <header className="page-header">
        <div>
          <p className="page-kicker">Database klien / riwayat order</p>
          <h1>{client.name}</h1>
        </div>
        <div className="button-row">
          <Link className="button" href="/projects/new">
            Proyek Baru
          </Link>
          <Link className="button-secondary" href="/clients">
            Kembali
          </Link>
        </div>
      </header>

      <section className="kpi-grid" aria-label="Ringkasan klien">
        {metrics.map((metric) => (
          <article
            className={`kpi-card kpi-card-${metric.color}`}
            key={metric.label}
          >
            <div className="kpi-label">{metric.label}</div>
            <div className="kpi-value">{metric.value}</div>
          </article>
        ))}
      </section>

      <section className="content-grid">
        <article className="card">
          <h2>Kontak</h2>
          <div className="list">
            <div className="row">
              <span>Nomor HP</span>
              <strong>{client.phone || "-"}</strong>
            </div>
            <div className="row">
              <span>Email</span>
              <strong>{client.email || "-"}</strong>
            </div>
            <div className="row">
              <span>Terdaftar</span>
              <strong>
                {new Date(client.created_at).toLocaleDateString("id-ID")}
              </strong>
            </div>
          </div>
          {client.notes ? <p className="muted">{client.notes}</p> : null}
        </article>

        <article className="card">
          <h2>Ringkasan hubungan</h2>
          <div className="finance-stack">
            <div className="finance-tile finance-tile-blue">
              <p>Total proyek</p>
              <strong>{projectRows.length}</strong>
            </div>
            <div className="finance-tile finance-tile-red">
              <p>Tagihan perlu dikejar</p>
              <strong>{formatRupiah(totalBalanceDue)}</strong>
            </div>
          </div>
        </article>
      </section>

      <section className="card">
        <h2>Riwayat proyek</h2>
        {projectSummaries.length > 0 ? (
          <div className="list">
            {projectSummaries.map(({ project, summary }) => (
              <Link className="row" href={`/projects/${project.id}`} key={project.id}>
                <div>
                  <strong>{project.name}</strong>
                  <p className="muted">
                    {project.project_type || "Custom order"} ·{" "}
                    {project.deadline_date
                      ? new Date(project.deadline_date).toLocaleDateString("id-ID")
                      : "Deadline belum diisi"}
                  </p>
                </div>
                <div>
                  <span className={`status ${statusTone(project.status)}`}>
                    {projectStatusLabels[project.status]}
                  </span>
                  <p className="muted">
                    Sisa {formatRupiah(Math.max(summary.balanceDue, 0))}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="muted">Klien ini belum punya proyek.</p>
        )}
      </section>
    </>
  );
}
