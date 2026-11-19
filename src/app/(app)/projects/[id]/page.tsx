import { PicSelect } from "@/components/pic-select";
import { readPicOptions } from "@/lib/pic-options";
import { ActionForm } from "@/components/action-form";
import Link from "@/components/app-link";
import { notFound } from "next/navigation";
import {
  deleteProjectCostLineAction,
  deleteProjectMaterialLineAction,
  saveProjectCostLineAction,
  saveProjectMaterialLineAction,
  updateProjectCostingAction,
} from "@/app/(app)/costing/actions";
import {
  createDefaultProjectTasksAction,
  updateTimelineEntryStatusAction,
} from "@/app/(app)/atelier/actions";
import { createProjectQualityCheckAction, updateAtelierProjectDetailsAction, updateAtelierProjectStatusAction, updateCalendarTaskDetailsAction, updateDecisionStatusAction, updateMaterialNeedStatusAction, updateProjectQualityCheckAction } from "@/app/(app)/workspace/actions";
import { createCalendarAgendaAction } from "@/app/(app)/workspace/actions";
import { MoneyInput } from "@/components/money-input";
import { PendingSubmitButton } from "@/components/pending-submit-button";
import { ProjectCostingErrorDialog } from "@/components/project-costing-error-dialog";
import {
  calculateChecklistProgress,
  timelineEntryStatusLabels,
  timelineEntryStatuses,
  timelineEntryTypeLabels,
  timelineEntryTypes,
  type ProjectTaskStatus,
  type TimelineEntryStatus,
  type TimelineEntryType,
} from "@/domain/atelier-workflow";
import { atelierDecisionStatusLabels, atelierDecisionStatuses, atelierProjectStatuses, atelierProjectTypes, atelierStatusFromTaskStatus, atelierTaskStatuses, atelierWorkflows, materialNeedStatusLabels, materialNeedStatuses, projectQualityStatusLabels, projectQualityStatuses, toCalendarDateKey, type AtelierDecisionStatus, type AtelierTaskStatus, type MaterialNeedStatus, type ProjectQualityStatus } from "@/domain/atelier-production";
import {
  defaultMeasurementFields,
} from "@/domain/measurements";
import { formatMaterialSku } from "@/domain/material-sku";
import {
  calculateMultiplierPrice,
  calculateProjectHpp,
  calculateTargetMarginPrice,
  costingLineStatusLabels,
  materialUnitLabels,
  type CostingLineStatus,
  type MaterialUnit,
} from "@/domain/project-costing";
import { calculateProjectSummary } from "@/domain/project-finance";
import {
  getProjectHealth,
  projectHealthLabels,
  projectHealthNextActions,
  projectHealthTones,
} from "@/domain/project-health";
import { projectStatusLabels, type ProjectStatus } from "@/domain/project-status";
import {
  expenseCategoryLabels,
  type ExpenseCategory,
  paymentTypeLabels,
  type PaymentType,
} from "@/domain/transaction-types";
import { requireCurrentBusiness } from "@/lib/business-context";
import { formatPercent, formatRupiah } from "@/lib/format";
import { createClient } from "@/lib/neon/server";

type ProjectDetailPageProps = {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<{
    costingError?: string;
  }>;
};

type ProjectDetail = {
  atelier_group: string | null;
  atelier_owner: string | null;
  atelier_stage: string | null;
  atelier_status: string | null;
  atelier_type: string | null;
  atelier_workflow: string | null;
  clients: {
    id: string;
    email: string | null;
    name: string;
    phone: string | null;
  } | null;
  deadline_date: string | null;
  estimated_cost_amount: number;
  financial_tracking_enabled: boolean;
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

type MeasurementSetRow = {
  created_at: string;
  id: string;
  measured_at: string;
  measurements: Record<string, string>;
  notes: string | null;
  title: string;
};

type TimelineEntryRow = {
  assigned_role: string | null;
  completed_at: string | null;
  entry_type: TimelineEntryType;
  id: string;
  notes: string | null;
  is_tentative: boolean;
  scheduled_time: string | null;
  scheduled_at: string | null;
  status: TimelineEntryStatus;
  title: string | null;
  timezone: string;
};

type ProjectTaskRow = {
  assigned_role: string | null;
  atelier_status: AtelierTaskStatus | null;
  completed_at: string | null;
  due_date: string | null;
  id: string;
  is_tentative: boolean;
  notes: string | null;
  scheduled_dates: Array<string | Date>;
  sort_order: number;
  start_date: string | null;
  status: ProjectTaskStatus;
  title: string;
  work_category: string | null;
  work_subline: string | null;
};

type ProjectDecisionRow = {
  assigned_to: string | null;
  id: string;
  notes: string | null;
  reviewer_region: string | null;
  status: AtelierDecisionStatus;
  target_date: string | null;
  title: string;
};
type ProjectMaterialNeedRow = { id: string; name: string; notes: string | null; quantity: number | null; status: MaterialNeedStatus; target_date: string | null; unit: string | null };
type ProjectQualityCheckRow = { id: string; notes: string | null; sort_order: number; status: ProjectQualityStatus; title: string };

type ProjectCostingRow = {
  id: string;
  manual_rent_price: number | null;
  manual_sell_price: number | null;
  notes: string | null;
  rent_multiplier: number;
  sell_multiplier: number;
  target_margin_percent: number;
  title: string;
};

type CostingMaterialLineRow = {
  costing_id: string;
  description: string | null;
  id: string;
  line_cost: number;
  manual_material_name: string | null;
  material_item_id: string | null;
  material_items: {
    color: string | null;
    name: string;
    sku_code: string | null;
    width_cm: number | null;
  } | null;
  saved_at: string | null;
  status: CostingLineStatus;
  unit: MaterialUnit;
  unit_cost_snapshot: number;
  used_quantity: number;
};

type CostingCostLineRow = {
  amount: number;
  category: ExpenseCategory;
  costing_id: string;
  expense_id: string | null;
  id: string;
  label: string;
  notes: string | null;
  paid_to: string | null;
  saved_at: string | null;
  status: CostingLineStatus;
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

function formatSavedAt(date: string) {
  return new Date(date).toLocaleString("id-ID", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default async function ProjectDetailPage({
  params,
  searchParams,
}: ProjectDetailPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const business = await requireCurrentBusiness();
  const ledger = await createClient();

  const { data: project, error: projectError } = await ledger
    .from("projects")
    .select(
      "id, name, project_type, status, quoted_amount, estimated_cost_amount, deadline_date, notes, clients(id, name, phone, email), financial_tracking_enabled, atelier_type, atelier_group, atelier_stage, atelier_owner, atelier_workflow, atelier_status",
    )
    .eq("business_id", business.id)
    .eq("id", id)
    .single<ProjectDetail>();

  if (projectError) {
    throw new Error(projectError.message);
  }

  if (!project) {
    notFound();
  }

  const { data: ensuredCostingId, error: ensureCostingError } = project.financial_tracking_enabled
    ? await ledger.rpc("ensure_project_costing", { target_project_id: id })
    : { data: null, error: null };

  if (ensureCostingError) {
    throw new Error(ensureCostingError.message);
  }

  const [
    { data: payments, error: paymentsError },
    { data: expenses, error: expensesError },
    { data: measurements, error: measurementsError },
    { data: timelineEntries, error: timelineError },
    { data: projectTasks, error: tasksError },
    { data: projectDecisions, error: decisionsError },
    { data: projectMaterialNeeds, error: materialNeedsError },
    { data: projectQualityChecks, error: qualityChecksError },
    { data: projectCosting, error: costingError },
    picOptions,
  ] = await Promise.all([
    project.financial_tracking_enabled
      ? ledger
        .from("payments")
        .select("id, payment_type, amount, payment_method, paid_at, notes")
        .eq("business_id", business.id)
        .eq("project_id", id)
        .order("paid_at", { ascending: false })
        .returns<PaymentRow[]>()
      : Promise.resolve({ data: [] as PaymentRow[], error: null }),
    project.financial_tracking_enabled
      ? ledger
        .from("expenses")
        .select("id, category, amount, paid_to, spent_at, notes")
        .eq("business_id", business.id)
        .eq("project_id", id)
        .order("spent_at", { ascending: false })
        .returns<ExpenseRow[]>()
      : Promise.resolve({ data: [] as ExpenseRow[], error: null }),
    project.clients?.id
      ? ledger
        .from("measurement_sets")
        .select("id, title, measured_at, measurements, notes, created_at")
        .eq("business_id", business.id)
        .eq("client_id", project.clients.id)
        .is("project_id", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .returns<MeasurementSetRow[]>()
      : Promise.resolve({ data: [] as MeasurementSetRow[], error: null }),
    ledger
      .from("project_timeline_entries")
      .select("id, entry_type, status, scheduled_at, scheduled_time, timezone, title, assigned_role, is_tentative, completed_at, notes")
      .eq("business_id", business.id)
      .eq("project_id", id)
      .order("scheduled_at", { ascending: true })
      .returns<TimelineEntryRow[]>(),
    ledger
      .from("project_tasks")
      .select("id, title, status, atelier_status, work_category, work_subline, assigned_role, start_date, due_date, scheduled_dates, is_tentative, sort_order, completed_at, notes")
      .eq("business_id", business.id)
      .eq("project_id", id)
      .order("sort_order", { ascending: true })
      .returns<ProjectTaskRow[]>(),
    ledger.from("project_decisions").select("id, title, status, assigned_to, reviewer_region, target_date, notes")
      .eq("business_id", business.id).eq("project_id", id).order("target_date", { ascending: true }).returns<ProjectDecisionRow[]>(),
    ledger.from("project_material_needs").select("id, name, quantity, unit, status, target_date, notes")
      .eq("business_id", business.id).eq("project_id", id).order("target_date", { ascending: true }).returns<ProjectMaterialNeedRow[]>(),
    ledger.from("project_quality_checks").select("id, title, status, sort_order, notes")
      .eq("business_id", business.id).eq("project_id", id).order("sort_order", { ascending: true }).returns<ProjectQualityCheckRow[]>(),
    ensuredCostingId
      ? ledger
        .from("project_costings")
        .select(
          "id, title, rent_multiplier, sell_multiplier, target_margin_percent, manual_rent_price, manual_sell_price, notes",
        )
        .eq("business_id", business.id)
        .eq("id", ensuredCostingId)
        .is("archived_at", null)
        .maybeSingle<ProjectCostingRow>()
      : Promise.resolve({ data: null, error: null }),
    ledger.auth.getUser().then(({ data: { user } }) => readPicOptions(user.id, business.id)),
  ]);

  const firstError =
    paymentsError ??
    expensesError ??
    measurementsError ??
    timelineError ??
    tasksError ??
    decisionsError ??
    materialNeedsError ??
    qualityChecksError ??
    costingError;
  if (firstError) {
    throw new Error(firstError.message);
  }

  if (project.financial_tracking_enabled && !projectCosting) {
    throw new Error("Quotation proyek tidak ditemukan.");
  }

  const paymentRows = payments ?? [];
  const expenseRows = expenses ?? [];
  const measurementRows = measurements ?? [];
  const timelineRows = timelineEntries ?? [];
  const taskRows = projectTasks ?? [];
  const decisionRows = projectDecisions ?? [];
  const materialNeedRows = projectMaterialNeeds ?? [];
  const qualityCheckRows = projectQualityChecks ?? [];
  const costing = projectCosting ?? {
    id: "",
    manual_rent_price: null,
    manual_sell_price: null,
    notes: null,
    rent_multiplier: 1,
    sell_multiplier: 1,
    target_margin_percent: 0,
    title: "",
  };

  const [
    { data: materialLines, error: materialLinesError },
    { data: costLines, error: costLinesError },
  ] = await Promise.all([
    ensuredCostingId
      ? ledger
        .from("project_costing_material_lines")
        .select(
          "id, costing_id, manual_material_name, material_item_id, description, used_quantity, unit, unit_cost_snapshot, line_cost, status, saved_at, material_items!project_costing_material_lines_material_item_id_fkey(name, color, sku_code, width_cm)",
        )
        .eq("business_id", business.id)
        .eq("costing_id", ensuredCostingId)
        .order("created_at", { ascending: true })
        .returns<CostingMaterialLineRow[]>()
      : Promise.resolve({ data: [] as CostingMaterialLineRow[], error: null }),
    ensuredCostingId
      ? ledger
        .from("project_costing_cost_lines")
        .select("id, costing_id, label, category, amount, paid_to, notes, status, saved_at, expense_id")
        .eq("business_id", business.id)
        .eq("costing_id", ensuredCostingId)
        .order("created_at", { ascending: true })
        .returns<CostingCostLineRow[]>()
      : Promise.resolve({ data: [] as CostingCostLineRow[], error: null }),
  ]);

  const costingDetailError = materialLinesError ?? costLinesError;

  if (costingDetailError) {
    throw new Error(costingDetailError.message);
  }

  const materialLineRows = materialLines ?? [];
  const costLineRows = costLines ?? [];
  const savedMaterialCostRows = materialLineRows
    .filter((line) => line.status === "saved")
    .map((line) => ({ amount: Number(line.line_cost) }));

  const summary = calculateProjectSummary(
    {
      estimatedCostAmount: Number(project.estimated_cost_amount),
      quotedAmount: Number(project.quoted_amount),
    },
    paymentRows.map((payment) => ({
      amount: Number(payment.amount),
      paymentType: payment.payment_type,
    })),
    [
      ...expenseRows.map((expense) => ({ amount: Number(expense.amount) })),
      ...savedMaterialCostRows,
    ],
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
  const health = getProjectHealth({
    deadlineDate: project.deadline_date,
    quotedAmount: Number(project.quoted_amount),
    status: project.status,
    summary,
  });
  const returnToProject = `/projects/${project.id}`;
  const quickPaymentHref = `/payments/new?projectId=${project.id}&returnTo=${encodeURIComponent(returnToProject)}`;
  const quickExpenseHref = `/expenses/new?projectId=${project.id}&returnTo=${encodeURIComponent(returnToProject)}`;
  const checklistProgress = calculateChecklistProgress(taskRows);
  const latestClientMeasurement = measurementRows[0];
  const quotationHpp = calculateProjectHpp({
    costLines: costLineRows.map((line) => ({
      amount: Number(line.amount),
    })),
    materialLines: materialLineRows.map((line) => ({
      lineCost: Number(line.line_cost),
    })),
  });
  const recordedHpp = calculateProjectHpp({
    costLines: costLineRows
      .filter((line) => line.status === "saved")
      .map((line) => ({ amount: Number(line.amount) })),
    materialLines: materialLineRows
      .filter((line) => line.status === "saved")
      .map((line) => ({ lineCost: Number(line.line_cost) })),
  });
  const rentSuggestion =
    costing.manual_rent_price ??
    calculateMultiplierPrice({
      hpp: quotationHpp,
      multiplier: Number(costing.rent_multiplier),
    });
  const sellSuggestion =
    costing.manual_sell_price ??
    calculateMultiplierPrice({
      hpp: quotationHpp,
      multiplier: Number(costing.sell_multiplier),
    });
  const targetMarginPrice = calculateTargetMarginPrice({
    hpp: quotationHpp,
    marginPercent: Number(costing.target_margin_percent),
  });

  return (
    <>
      {query.costingError ? (
        <ProjectCostingErrorDialog message={query.costingError} />
      ) : null}

      <header className="page-header">
        <div>
          <p className="page-kicker">
            {project.clients?.name ?? "Tanpa nama klien"} /{" "}
            {project.project_type ?? "custom order"}
          </p>
          <h1>{project.name}</h1>
        </div>
        <div className="button-row">
          {project.financial_tracking_enabled ? <>
            <Link className="button" href={quickPaymentHref}>Catat Pembayaran</Link>
            <Link className="button-secondary" href={quickExpenseHref}>Catat Pengeluaran</Link>
            <Link className="button" href={`/projects/${project.id}/edit`}>Edit Proyek</Link>
          </> : null}
          <Link className="button-secondary" href="/projects">
            Kembali
          </Link>
        </div>
      </header>

      {project.financial_tracking_enabled ? <>
      <section className="kpi-grid" aria-label="Ringkasan proyek">
        {summaryCards.map((card) => (
          <article className={`kpi-card kpi-card-${card.color}`} key={card.label}>
            <div className="kpi-label">{card.label}</div>
            <div className="kpi-value">{card.value}</div>
          </article>
        ))}
      </section>

      <article className="card health-card">
        <div className="health-card-header">
          <div>
            <p className="page-kicker">Kesehatan proyek</p>
            <h2>Prioritas owner berikutnya</h2>
          </div>
          <span className={`status status-${projectHealthTones[health]}`}>
            {projectHealthLabels[health]}
          </span>
        </div>
        <div className="health-grid">
          <div className="health-metric">
            <span>Sisa tagihan</span>
            <strong>{formatRupiah(Math.max(summary.balanceDue, 0))}</strong>
          </div>
          <div className="health-metric">
            <span>Margin</span>
            <strong>{formatPercent(summary.marginPercent)}</strong>
          </div>
          <div className="health-metric">
            <span>Cash position</span>
            <strong>{formatRupiah(summary.cashPositionNow)}</strong>
          </div>
        </div>
        <p className="next-action">{projectHealthNextActions[health]}</p>
      </article>
      </> : <section className="card">
        <div className="section-heading"><div><p className="page-kicker">Proyek operasional · tanpa pembukuan order</p><h2>Status produksi</h2></div><Link className="button-secondary" href="/calendar">Buka kalender</Link></div>
        <div className="content-grid">
          <ActionForm action={updateAtelierProjectStatusAction} className="form-stack"><input name="projectId" type="hidden" value={project.id} /><label className="field"><span>Status proyek</span><select className="input" defaultValue={project.atelier_status ?? "Planning"} name="status">{atelierProjectStatuses.map((status) => <option key={status} value={status}>{status}</option>)}</select></label><button className="button" type="submit">Perbarui status</button></ActionForm>
          <div className="list">{project.atelier_type ? <div className="row"><span>Jenis</span><strong>{project.atelier_type}</strong></div> : null}{project.atelier_group ? <div className="row"><span>Kelompok</span><strong>{project.atelier_group}</strong></div> : null}{project.atelier_stage ? <div className="row"><span>Tahap</span><strong>{project.atelier_stage}</strong></div> : null}{project.atelier_owner ? <div className="row"><span>PIC proyek</span><strong>{project.atelier_owner}</strong></div> : null}{project.atelier_workflow ? <div className="row"><span>Alur</span><strong>{project.atelier_workflow}</strong></div> : null}{project.deadline_date ? <div className="row"><span>Target</span><strong>{new Date(`${project.deadline_date}T00:00:00`).toLocaleDateString("id-ID")}</strong></div> : null}</div>
        </div>
        <ActionForm action={updateAtelierProjectDetailsAction} className="form-grid"><input name="projectId" type="hidden" value={project.id} /><label className="field"><span>Nama proyek</span><input className="input" defaultValue={project.name} name="name" required /></label><label className="field"><span>Jenis</span><select className="input" defaultValue={project.atelier_type ?? ""} name="type"><option value="">Pilih jenis</option>{atelierProjectTypes.map((type) => <option key={type}>{type}</option>)}</select></label><label className="field"><span>Kelompok / proyek induk</span><input className="input" defaultValue={project.atelier_group ?? ""} name="group" /></label><label className="field"><span>Tahap saat ini</span><input className="input" defaultValue={project.atelier_stage ?? ""} name="stage" /></label><label className="field"><span>PIC proyek</span><PicSelect roles={picOptions} initialRole={project.atelier_owner} name="owner" /></label><label className="field"><span>Alur progres</span><select className="input" defaultValue={project.atelier_workflow ?? ""} name="workflow"><option value="">Otomatis sesuai jenis</option>{atelierWorkflows.map((workflow) => <option key={workflow}>{workflow}</option>)}</select></label><label className="field field-full"><span>Catatan proyek</span><textarea className="input" defaultValue={project.notes ?? ""} name="notes" rows={3} /></label><button className="button-secondary field-full" type="submit">Simpan detail proyek</button></ActionForm>
      </section>}

      {project.financial_tracking_enabled ? <section className="content-grid" id="project-costing-section">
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
      </section> : null}

      {project.financial_tracking_enabled ? <section className="content-grid">
        <article className="card">
          <div className="section-heading">
            <h2>HPP dan quotation</h2>
            <span className="status status-info">1 quotation</span>
          </div>
          <div className="finance-stack">
            <div className="finance-tile finance-tile-blue">
              <p>HPP quotation</p>
              <strong>{formatRupiah(quotationHpp)}</strong>
            </div>
            <div className="finance-tile finance-tile-green">
              <p>HPP tercatat</p>
              <strong>{formatRupiah(recordedHpp)}</strong>
            </div>
            <div className="finance-tile finance-tile-blue">
              <p>Saran rent / sell</p>
              <strong>
                {formatRupiah(rentSuggestion)} / {formatRupiah(sellSuggestion)}
              </strong>
            </div>
            <div className="finance-tile finance-tile-red">
              <p>Harga target margin</p>
              <strong>{formatRupiah(targetMarginPrice)}</strong>
            </div>
          </div>

          <ActionForm action={updateProjectCostingAction} className="form-stack">
            <input name="projectId" type="hidden" value={project.id} />
            <input name="costingId" type="hidden" value={costing.id} />
            <div className="form-grid">
              <div className="field">
                <label htmlFor="rentMultiplier">Multiplier rent</label>
                <input
                  className="input"
                  defaultValue={Number(costing.rent_multiplier)}
                  id="rentMultiplier"
                  min="0"
                  name="rentMultiplier"
                  required
                  step="0.1"
                  type="number"
                />
              </div>
              <div className="field">
                <label htmlFor="sellMultiplier">Multiplier sell</label>
                <input
                  className="input"
                  defaultValue={Number(costing.sell_multiplier)}
                  id="sellMultiplier"
                  min="0"
                  name="sellMultiplier"
                  required
                  step="0.1"
                  type="number"
                />
              </div>
              <div className="field">
                <label htmlFor="targetMarginPercent">Target margin %</label>
                <input
                  className="input"
                  defaultValue={Number(costing.target_margin_percent)}
                  id="targetMarginPercent"
                  max="99"
                  min="0"
                  name="targetMarginPercent"
                  required
                  step="0.1"
                  type="number"
                />
              </div>
              <div className="field">
                <label htmlFor="manualRentPrice">Override rent</label>
                <MoneyInput
                  defaultValue={costing.manual_rent_price}
                  id="manualRentPrice"
                  name="manualRentPrice"
                />
              </div>
              <div className="field">
                <label htmlFor="manualSellPrice">Override sell</label>
                <MoneyInput
                  defaultValue={costing.manual_sell_price}
                  id="manualSellPrice"
                  name="manualSellPrice"
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="costingNotes">Catatan quotation</label>
              <textarea
                className="textarea"
                defaultValue={costing.notes ?? ""}
                id="costingNotes"
                name="notes"
              />
            </div>
            <PendingSubmitButton
              className="button-secondary compact-button"
              pendingLabel="Menyimpan..."
            >
              Simpan Quotation
            </PendingSubmitButton>
          </ActionForm>

          {materialLineRows.length > 0 ? (
            <div className="list costing-sublist">
              {materialLineRows.map((line) => (
                <div className="row" key={line.id}>
                  <div>
                    <strong>
                      {line.material_items
                        ? formatMaterialSku({
                            color: line.material_items.color,
                            name: line.material_items.name,
                            skuCode: line.material_items.sku_code,
                            widthCm: line.material_items.width_cm,
                          })
                        : line.manual_material_name ?? "Bahan manual"}
                    </strong>
                    <p className="muted">
                      {costingLineStatusLabels[line.status]} /{" "}
                      {Number(line.used_quantity)} {materialUnitLabels[line.unit]} x{" "}
                      {formatRupiah(Number(line.unit_cost_snapshot))}
                    </p>
                    {line.description ? (
                      <p className="muted">{line.description}</p>
                    ) : null}
                  </div>
                  <div className="inline-form">
                    <strong>{formatRupiah(Number(line.line_cost))}</strong>
                    {line.status === "draft" && business.role === "owner" ? (
                      <ActionForm action={saveProjectMaterialLineAction}>
                        <input name="projectId" type="hidden" value={project.id} />
                        <input name="lineId" type="hidden" value={line.id} />
                        <PendingSubmitButton
                          className="button compact-button"
                          pendingLabel="Mencatat..."
                        >
                          Catat
                        </PendingSubmitButton>
                      </ActionForm>
                    ) : null}
                    {(line.status === "draft" || business.role === "owner") ? (
                      <ActionForm action={deleteProjectMaterialLineAction}>
                        <input name="projectId" type="hidden" value={project.id} />
                        <input name="lineId" type="hidden" value={line.id} />
                        <PendingSubmitButton
                          className="button-secondary compact-button"
                          pendingLabel="Menghapus..."
                        >
                          Hapus
                        </PendingSubmitButton>
                      </ActionForm>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {costLineRows.length > 0 ? (
            <div className="list costing-sublist">
              {costLineRows.map((line) => (
                <div className="row" key={line.id}>
                  <div>
                    <strong>{line.label}</strong>
                    <p className="muted">
                      {costingLineStatusLabels[line.status]} /{" "}
                      {expenseCategoryLabels[line.category]}
                      {line.paid_to ? ` / ${line.paid_to}` : ""}
                    </p>
                  </div>
                  <div className="inline-form">
                    <strong>{formatRupiah(Number(line.amount))}</strong>
                    {line.status === "draft" && business.role === "owner" ? (
                      <ActionForm action={saveProjectCostLineAction}>
                        <input name="projectId" type="hidden" value={project.id} />
                        <input name="lineId" type="hidden" value={line.id} />
                        <PendingSubmitButton
                          className="button compact-button"
                          pendingLabel="Mencatat..."
                        >
                          Catat
                        </PendingSubmitButton>
                      </ActionForm>
                    ) : null}
                    {(line.status === "draft" || business.role === "owner") ? (
                      <ActionForm action={deleteProjectCostLineAction}>
                        <input name="projectId" type="hidden" value={project.id} />
                        <input name="lineId" type="hidden" value={line.id} />
                        <PendingSubmitButton
                          className="button-secondary compact-button"
                          pendingLabel="Menghapus..."
                        >
                          Hapus
                        </PendingSubmitButton>
                      </ActionForm>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </article>

        <article className="card">
          <div className="section-heading">
            <h2>Ubah quotation</h2>
            <span className="status status-info">1 worksheet</span>
          </div>
          <p className="muted">
            Tambah atau ubah line bahan dan jasa dari worksheet quotation yang
            sama dengan form buat/edit proyek. Line yang sudah tercatat tetap
            read-only.
          </p>
          <Link
            className="button-secondary compact-button"
            href={`/projects/${project.id}/edit?quotation=1#edit-project-quotation-section`}
          >
            Buka Worksheet Quotation
          </Link>
        </article>
      </section> : null}

      {project.clients?.id ? <section className="card">
        <div className="section-heading">
          <div>
            <p className="page-kicker">Dari profil klien</p>
            <h2>Ukuran klien terkini</h2>
            {latestClientMeasurement ? (
              <p className="muted">
                Disimpan {formatSavedAt(latestClientMeasurement.created_at)}
              </p>
            ) : (
              <p className="muted">
                Belum ada ukuran di profil klien.
              </p>
            )}
          </div>
          {project.clients?.id ? (
            <Link
              className="button-secondary compact-button"
              href={`/clients/${project.clients.id}`}
            >
              Buka Klien
            </Link>
          ) : null}
        </div>
        {latestClientMeasurement ? (
          <div className="measurement-history-grid">
            {defaultMeasurementFields.map((field) => (
              <div className="history-measurement" key={field.key}>
                <span>{field.label}</span>
                <strong>
                  {latestClientMeasurement.measurements[field.key] || "-"}
                </strong>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">
            Tambahkan ukuran dari halaman klien supaya semua proyek mengambil
            angka terbaru yang sama.
          </p>
        )}
      </section> : null}

      <section className="content-grid">
        <article className="card">
          <div className="section-heading"><div><p className="page-kicker">Review produksi</p><h2>Keputusan</h2></div><Link className="button-secondary compact-button" href="/decisions">Antrean keputusan</Link></div>
          {decisionRows.length ? <div className="list">{decisionRows.map((decision) => <div className="row" key={decision.id}><div><strong>{decision.title}</strong><p className="muted">{decision.assigned_to ?? "Belum ditugaskan"}{decision.reviewer_region ? ` · ${decision.reviewer_region}` : ""}{decision.target_date ? ` · ${new Date(`${decision.target_date}T00:00:00`).toLocaleDateString("id-ID")}` : ""}</p>{decision.notes ? <p className="muted">{decision.notes}</p> : null}</div><ActionForm action={updateDecisionStatusAction} className="inline-form"><input name="decisionId" type="hidden" value={decision.id} /><input name="projectId" type="hidden" value={project.id} /><select aria-label={`Status ${decision.title}`} className="input" defaultValue={decision.status} name="status">{atelierDecisionStatuses.map((status) => <option key={status} value={status}>{atelierDecisionStatusLabels[status]}</option>)}</select><button className="button-secondary" type="submit">Update</button></ActionForm></div>)}</div> : <p className="muted">Belum ada keputusan untuk proyek ini.</p>}
        </article>
        <article className="card">
          <div className="section-heading"><div><p className="page-kicker">Kesiapan produksi</p><h2>Kebutuhan bahan</h2></div><Link className="button-secondary compact-button" href="/materials">Buka tracker bahan</Link></div>
          {materialNeedRows.length ? <div className="list">{materialNeedRows.map((need) => <div className="row" key={need.id}><div><strong>{need.name}</strong><p className="muted">{need.quantity ? `${Number(need.quantity)} ${need.unit ?? ""}` : "Jumlah belum ditentukan"}{need.target_date ? ` · ${new Date(`${need.target_date}T00:00:00`).toLocaleDateString("id-ID")}` : ""}</p>{need.notes ? <p className="muted">{need.notes}</p> : null}</div><ActionForm action={updateMaterialNeedStatusAction} className="inline-form"><input name="needId" type="hidden" value={need.id} /><input name="projectId" type="hidden" value={project.id} /><select aria-label={`Status ${need.name}`} className="input" defaultValue={need.status} name="status">{materialNeedStatuses.map((status) => <option key={status} value={status}>{materialNeedStatusLabels[status]}</option>)}</select><button className="button-secondary" type="submit">Update</button></ActionForm></div>)}</div> : <p className="muted">Belum ada kebutuhan bahan untuk proyek ini.</p>}
        </article>
      </section>

      <section className="card">
        <div className="section-heading"><div><p className="page-kicker">Finalisasi produksi</p><h2>Checklist kualitas</h2><p className="muted">{qualityCheckRows.filter((check) => check.status === "passed").length} dari {qualityCheckRows.length} pemeriksaan lulus</p></div></div>
        {qualityCheckRows.length ? <div className="list">{qualityCheckRows.map((check) => <div className="row" key={check.id}><div><strong>{check.title}</strong>{check.notes ? <p className="muted">{check.notes}</p> : null}</div><ActionForm action={updateProjectQualityCheckAction} className="inline-form"><input name="projectId" type="hidden" value={project.id} /><input name="qualityCheckId" type="hidden" value={check.id} /><select aria-label={`Status ${check.title}`} className="input" defaultValue={check.status} name="status">{projectQualityStatuses.map((status) => <option key={status} value={status}>{projectQualityStatusLabels[status]}</option>)}</select><button className="button-secondary" type="submit">Update</button></ActionForm></div>)}</div> : <p className="muted">Belum ada pemeriksaan kualitas.</p>}
        <ActionForm action={createProjectQualityCheckAction} className="inline-form"><input name="projectId" type="hidden" value={project.id} /><input aria-label="Nama pemeriksaan kualitas" className="input" name="title" placeholder="Contoh: cek kelim dan kancing" required /><input aria-label="Catatan pemeriksaan" className="input" name="notes" placeholder="Catatan, jika ada" /><button className="button-secondary" type="submit">Tambah pemeriksaan</button></ActionForm>
      </section>

      <section className="content-grid">
        <article className="card">
          <div className="section-heading">
            <h2>Fitting dan revisi</h2>
            <span className="status status-info">
              {timelineRows.length} agenda
            </span>
          </div>
          {timelineRows.length > 0 ? (
            <div className="list">
              {timelineRows.map((entry) => (
                <div className="row" key={entry.id}>
                  <div>
                    <strong>{entry.title || timelineEntryTypeLabels[entry.entry_type]}</strong>
                    <p className="muted">
                      {entry.scheduled_at
                        ? `${new Date(`${entry.scheduled_at}T00:00:00`).toLocaleDateString("id-ID")}${entry.scheduled_time ? ` · ${entry.scheduled_time.slice(0, 5)} WIB` : ""}`
                        : "Tanggal belum diisi"}
                      {entry.assigned_role ? ` · ${entry.assigned_role}` : ""}
                      {entry.is_tentative ? " · Tentatif" : ""}
                      {entry.completed_at
                        ? ` - selesai ${new Date(entry.completed_at).toLocaleDateString(
                            "id-ID",
                          )}`
                        : ""}
                    </p>
                    {entry.notes ? <p className="muted">{entry.notes}</p> : null}
                  </div>
                  <ActionForm action={updateTimelineEntryStatusAction} className="inline-form">
                    <input name="entryId" type="hidden" value={entry.id} />
                    <input name="projectId" type="hidden" value={project.id} />
                    <select
                      className="select compact-select"
                      defaultValue={entry.status}
                      name="status"
                    >
                      {timelineEntryStatuses.map((status) => (
                        <option key={status} value={status}>
                          {timelineEntryStatusLabels[status]}
                        </option>
                      ))}
                    </select>
                    <button className="button-secondary compact-button" type="submit">
                      Update
                    </button>
                  </ActionForm>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">
              Belum ada agenda fitting, revisi, approval, atau delivery.
            </p>
          )}
        </article>

        <article className="card">
          <h2>Tambah agenda</h2>
          <ActionForm action={createCalendarAgendaAction} className="form-stack">
            <input name="projectId" type="hidden" value={project.id} />
            <div className="field">
              <label htmlFor="entryType">Tipe agenda</label>
              <select className="select" id="entryType" name="entryType" required>
                {timelineEntryTypes.map((entryType) => (
                  <option key={entryType} value={entryType}>
                    {timelineEntryTypeLabels[entryType]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field"><label htmlFor="agendaTitle">Judul</label><input className="input" id="agendaTitle" name="title" placeholder="Contoh: fitting pertama" required /></div>
            <div className="field">
              <label htmlFor="scheduledAt">Tanggal</label>
              <input
                className="input"
                id="scheduledAt"
                name="scheduledAt"
                type="date"
              />
            </div>
            <div className="field"><label htmlFor="scheduledTime">Jam WIB</label><input className="input" id="scheduledTime" name="scheduledTime" type="time" /></div>
            <div className="field"><label htmlFor="agendaAssignedRole">PIC / peran</label><PicSelect roles={picOptions} id="agendaAssignedRole" /></div>
            <div className="field">
              <label htmlFor="timelineNotes">Catatan</label>
              <textarea className="textarea" id="timelineNotes" name="notes" />
            </div>
            <label className="checkbox-field"><input name="isTentative" type="checkbox" /><span>Tandai sebagai tentative</span></label>
            <div className="form-actions">
              <button className="button" type="submit">
                Simpan Agenda
              </button>
            </div>
          </ActionForm>
        </article>
      </section>

      <section className="card">
        <div className="section-heading">
          <div>
            <h2>Checklist produksi</h2>
            <p className="muted">
              {checklistProgress.done} dari {checklistProgress.total} tahap
              selesai ({checklistProgress.percent}%).
            </p>
          </div>
          {taskRows.length === 0 ? (
            <ActionForm action={createDefaultProjectTasksAction}>
              <input name="projectId" type="hidden" value={project.id} />
              <button className="button" type="submit">
                Buat Checklist
              </button>
            </ActionForm>
          ) : null}
        </div>
        {taskRows.length > 0 ? (
          <div className="task-grid">
          {taskRows.map((task) => (
              <ActionForm
                action={updateCalendarTaskDetailsAction}
                className="task-row"
                key={task.id}
              >
                <input name="projectId" type="hidden" value={project.id} />
                <input name="taskId" type="hidden" value={task.id} />
                <div>
                  <p className="muted">Pekerjaan {task.sort_order}{task.completed_at ? ` · selesai ${new Date(task.completed_at).toLocaleDateString("id-ID")}` : ""}{task.is_tentative ? " · Tentatif" : ""}</p>
                  <label className="field"><span>Nama pekerjaan</span><input className="input" defaultValue={task.title} name="title" required /></label>
                  <div className="form-grid"><label className="field"><span>Kategori / tahap</span><input className="input" defaultValue={task.work_category ?? ""} name="category" /></label><label className="field"><span>PIC / peran</span><PicSelect roles={picOptions} initialRole={task.assigned_role} /></label><label className="field"><span>Tanggal mulai</span><input className="input" defaultValue={task.start_date ?? ""} name="startDate" type="date" /></label><label className="field"><span>Tanggal target</span><input className="input" defaultValue={task.due_date ?? ""} name="dueDate" type="date" /></label><label className="field"><span>Status</span><select className="input" defaultValue={task.atelier_status ?? atelierStatusFromTaskStatus(task.status)} name="status">{atelierTaskStatuses.map((status) => <option key={status} value={status}>{status}</option>)}</select></label><label className="field"><span>Detail subpekerjaan</span><input className="input" defaultValue={task.work_subline ?? ""} name="subline" /></label></div>
                  <label className="field"><span>Tanggal kerja (pisahkan koma)</span><input className="input" defaultValue={(task.scheduled_dates ?? []).map(toCalendarDateKey).join(", ")} name="workDates" placeholder="YYYY-MM-DD, YYYY-MM-DD" /></label>
                  <label className="field"><span>Catatan</span><textarea className="input" defaultValue={task.notes ?? ""} name="notes" rows={2} /></label>
                </div>
                <button className="button-secondary compact-button" type="submit">Simpan pekerjaan</button>
              </ActionForm>
            ))}
          </div>
        ) : (
          <p className="muted">
            Checklist belum dibuat untuk proyek ini. Proyek baru akan otomatis
            mendapat checklist default.
          </p>
        )}
      </section>

      {project.financial_tracking_enabled ? <section className="content-grid">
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
      </section> : null}
    </>
  );
}
