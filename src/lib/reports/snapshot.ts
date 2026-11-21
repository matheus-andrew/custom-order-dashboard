import "server-only";
import { buildBusinessReport, type BusinessReport } from "@/domain/business-reports";
import type { ProjectStatus } from "@/domain/project-status";
import type { createClient } from "@/lib/neon/server";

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

export type ReportSnapshot = { businessName: string; reportMonth: string; report: BusinessReport };

export async function readReport(businessId: string, businessName: string, ledger: Awaited<ReturnType<typeof createClient>>): Promise<ReportSnapshot> {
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
      .eq("business_id", businessId)
      .eq("financial_tracking_enabled", true)
      .order("created_at", { ascending: false })
      .returns<ProjectRow[]>(),
    ledger
      .from("payments")
      .select("project_id, payment_type, amount, paid_at")
      .eq("business_id", businessId)
      .returns<PaymentRow[]>(),
    ledger
      .from("expenses")
      .select("project_id, amount, spent_at")
      .eq("business_id", businessId)
      .returns<ExpenseRow[]>(),
  ]);

  const firstError = projectsError ?? paymentsError ?? expensesError;
  if (firstError) {
    throw new Error(firstError.message);
  }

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
          .select("costing_id, line_cost, saved_at")
          .eq("business_id", businessId)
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

  return { businessName, reportMonth: monthLabel(), report };
}
