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
import { createClient } from "@/lib/neon/server";
import { CashDashboard } from "@/components/dashboard/cash-dashboard";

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

function getMonthKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}`;
}

export default async function DashboardPage() {
  const business = await requireCurrentBusiness();
  requireOwner(business);

  const ledger = await createClient();
  const [{ data: projects, error: projectsError }, { data: payments, error: paymentsError }, { data: expenses, error: expensesError }] =
    await Promise.all([
      ledger
        .from("projects")
        .select(
          "id, name, status, quoted_amount, estimated_cost_amount, deadline_date, clients(name)",
        )
        .eq("business_id", business.id)
        .eq("financial_tracking_enabled", true)
        .order("deadline_date", { ascending: true })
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

  const projectRows = projects ?? [];
  const paymentRows = payments ?? [];
  const expenseRows = expenses ?? [];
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

  const activeReceivables = activeSummaries.reduce(
    (total, item) => total + Math.max(item.summary.balanceDue, 0),
    0,
  );
  const cashPositionActive = activeSummaries.reduce(
    (total, item) => total + item.summary.cashPositionNow,
    0,
  );
  const completedProfit = summaries
    .filter(({ project }) => project.status === "completed")
    .reduce((total, item) => total + item.summary.actualProfitIfFullyPaid, 0);
  const estimatedNetPosition = cashPositionActive + activeReceivables;

  const monthlySeries = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - (5 - index));

    return {
      inflow: 0,
      label: date.toLocaleDateString("id-ID", { month: "short" }),
      outflow: 0,
      key: getMonthKey(date),
    };
  });
  const monthlySeriesByKey = new Map(
    monthlySeries.map((point) => [point.key, point]),
  );

  paymentRows.forEach((payment) => {
    const point = monthlySeriesByKey.get(getMonthKey(new Date(payment.paid_at)));
    if (!point) {
      return;
    }

    if (payment.payment_type === "refund") {
      point.outflow += Number(payment.amount);
    } else {
      point.inflow += Number(payment.amount);
    }
  });

  projectExpenseRows.forEach((expense) => {
    const point = monthlySeriesByKey.get(getMonthKey(new Date(expense.spent_at)));
    if (point) {
      point.outflow += Number(expense.amount);
    }
  });

  const metrics = [
    {
      detail: "Termasuk deposit, progress, final, adjustment, dikurangi refund",
      label: "Uang diterima bulan ini",
      tone: "green" as const,
      value: formatRupiah(moneyReceivedThisMonth),
    },
    {
      detail: "Sisa tagihan dari proyek yang masih aktif",
      label: "Sisa tagihan aktif",
      tone: "violet" as const,
      value: formatRupiah(activeReceivables),
    },
    {
      detail: "Bahan, worker, vendor, transport, packaging, revisi",
      label: "Pengeluaran bulan ini",
      tone: "red" as const,
      value: formatRupiah(expensesThisMonth),
    },
    {
      detail: "Berdasarkan proyek berstatus selesai",
      label: "Laba proyek selesai",
      tone: "blue" as const,
      value: formatRupiah(completedProfit),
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
  const attentionItems = [
    ...(overdueProjectCount > 0
      ? [
          {
            detail: "Ada project aktif yang melewati deadline.",
            href: "/projects",
            label: "Lewat deadline",
            tone: "red" as const,
            value: String(overdueProjectCount),
          },
        ]
      : []),
    ...(needsCollectionProjectCount > 0
      ? [
          {
            detail: "Sisa tagihan aktif perlu ditagih sebelum delivery.",
            href: "/projects",
            label: "Perlu ditagih",
            tone: "yellow" as const,
            value: String(needsCollectionProjectCount),
          },
        ]
      : []),
    ...(overspentProjectCount > 0
      ? [
          {
            detail: "Biaya tercatat melewati harga deal project.",
            href: "/projects",
            label: "Biaya melewati harga",
            tone: "red" as const,
            value: String(overspentProjectCount),
          },
        ]
      : []),
    ...(dueSoon.length > 0
      ? [
          {
            detail: `${dueSoon[0].project.name} - ${projectHealthLabels[dueSoon[0].health]}`,
            href: `/projects/${dueSoon[0].project.id}`,
            label: "Deadline terdekat",
            tone: projectHealthTones[dueSoon[0].health] === "danger" ? ("red" as const) : ("blue" as const),
            value: dueSoon[0].project.deadline_date
              ? new Date(dueSoon[0].project.deadline_date).toLocaleDateString(
                  "id-ID",
                )
              : "-",
          },
        ]
      : []),
  ];

  return (
    <CashDashboard
      activeProjectCount={activeSummaries.length}
      attentionItems={attentionItems}
      cashPositionActive={formatRupiah(cashPositionActive)}
      completedProfit={formatRupiah(completedProfit)}
      estimatedNetPosition={formatRupiah(estimatedNetPosition)}
      expensesThisMonth={formatRupiah(expensesThisMonth)}
      metrics={metrics}
      monthlySeries={monthlySeries.map(({ inflow, label, outflow }) => ({
        inflow,
        label,
        outflow,
      }))}
      receivedThisMonth={formatRupiah(moneyReceivedThisMonth)}
      taxBasis={formatRupiah(moneyReceivedThisMonth - expensesThisMonth)}
      totalReceivables={formatRupiah(activeReceivables)}
    />
  );
}
