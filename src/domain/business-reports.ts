import { calculateProjectSummary, type ProjectSummary } from "./project-finance";
import { isActiveProjectStatus, type ProjectStatus } from "./project-status";

export type ReportProject = {
  clientName: string | null;
  deadlineDate: string | null;
  estimatedCostAmount: number;
  id: string;
  name: string;
  quotedAmount: number;
  status: ProjectStatus;
};

export type ReportPayment = {
  amount: number;
  paidAt: string;
  paymentType: "deposit" | "progress" | "final" | "adjustment" | "refund";
  projectId: string;
};

export type ReportExpense = {
  amount: number;
  projectId: string;
  spentAt: string;
};

export type ProjectReportItem = {
  clientName: string | null;
  deadlineDate: string | null;
  id: string;
  isActive: boolean;
  name: string;
  status: ProjectStatus;
  summary: ProjectSummary;
};

export type BusinessReport = {
  activeCashPosition: number;
  activeProjectCount: number;
  activeProjectsWithBalance: ProjectReportItem[];
  cashReceivedThisMonthInActiveProjects: number;
  completedProfit: number;
  completedProjectCount: number;
  expensesThisMonthInActiveProjects: number;
  mostProfitableCompletedProject: ProjectReportItem | null;
  overspentProjects: ProjectReportItem[];
  totalActiveBalanceDue: number;
};

function isSameMonth(dateValue: string, today: Date) {
  const date = new Date(dateValue);

  return (
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth()
  );
}

export function buildBusinessReport(
  projects: ReportProject[],
  payments: ReportPayment[],
  expenses: ReportExpense[],
  today = new Date(),
): BusinessReport {
  const items = projects.map<ProjectReportItem>((project) => {
    const projectPayments = payments.filter(
      (payment) => payment.projectId === project.id,
    );
    const projectExpenses = expenses.filter(
      (expense) => expense.projectId === project.id,
    );
    const summary = calculateProjectSummary(
      {
        estimatedCostAmount: project.estimatedCostAmount,
        quotedAmount: project.quotedAmount,
      },
      projectPayments.map((payment) => ({
        amount: payment.amount,
        paymentType: payment.paymentType,
      })),
      projectExpenses.map((expense) => ({ amount: expense.amount })),
    );

    return {
      clientName: project.clientName,
      deadlineDate: project.deadlineDate,
      id: project.id,
      isActive: isActiveProjectStatus(project.status),
      name: project.name,
      status: project.status,
      summary,
    };
  });

  const activeItems = items.filter((item) => item.isActive);
  const completedItems = items.filter((item) => item.status === "completed");
  const activeProjectIds = new Set(activeItems.map((item) => item.id));
  const thisMonthActivePayments = payments.filter(
    (payment) =>
      activeProjectIds.has(payment.projectId) && isSameMonth(payment.paidAt, today),
  );
  const thisMonthActiveExpenses = expenses.filter(
    (expense) =>
      activeProjectIds.has(expense.projectId) && isSameMonth(expense.spentAt, today),
  );
  const sortedCompletedProjects = [...completedItems].sort(
    (left, right) =>
      right.summary.actualProfitIfFullyPaid -
      left.summary.actualProfitIfFullyPaid,
  );

  return {
    activeCashPosition: activeItems.reduce(
      (total, item) => total + item.summary.cashPositionNow,
      0,
    ),
    activeProjectCount: activeItems.length,
    activeProjectsWithBalance: activeItems
      .filter((item) => item.summary.balanceDue > 0)
      .sort((left, right) => right.summary.balanceDue - left.summary.balanceDue),
    cashReceivedThisMonthInActiveProjects: thisMonthActivePayments.reduce(
      (total, payment) =>
        payment.paymentType === "refund"
          ? total - payment.amount
          : total + payment.amount,
      0,
    ),
    completedProfit: completedItems.reduce(
      (total, item) => total + item.summary.actualProfitIfFullyPaid,
      0,
    ),
    completedProjectCount: completedItems.length,
    expensesThisMonthInActiveProjects: thisMonthActiveExpenses.reduce(
      (total, expense) => total + expense.amount,
      0,
    ),
    mostProfitableCompletedProject: sortedCompletedProjects[0] ?? null,
    overspentProjects: items
      .filter((item) => item.summary.actualProfitIfFullyPaid < 0)
      .sort(
        (left, right) =>
          left.summary.actualProfitIfFullyPaid -
          right.summary.actualProfitIfFullyPaid,
      ),
    totalActiveBalanceDue: activeItems.reduce(
      (total, item) => total + Math.max(item.summary.balanceDue, 0),
      0,
    ),
  };
}
