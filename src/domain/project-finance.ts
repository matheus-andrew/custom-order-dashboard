export type ProjectAmount = {
  quotedAmount: number;
  estimatedCostAmount: number;
};

export type ProjectPayment = {
  paymentType: "deposit" | "progress" | "final" | "adjustment" | "refund";
  amount: number;
};

export type ProjectExpense = {
  amount: number;
};

export type ProjectSummary = {
  totalPaymentsReceived: number;
  nonRefundPaymentsReceived: number;
  totalRefunds: number;
  totalExpenses: number;
  balanceDue: number;
  estimatedProfit: number;
  actualProfitIfFullyPaid: number;
  cashPositionNow: number;
  marginPercent: number;
};

const roundMoney = (value: number) => Math.round(value);

const sumMoney = (values: number[]) =>
  roundMoney(values.reduce((total, value) => total + value, 0));

export function calculateProjectSummary(
  project: ProjectAmount,
  payments: ProjectPayment[],
  expenses: ProjectExpense[],
): ProjectSummary {
  const refunds = payments.filter((payment) => payment.paymentType === "refund");
  const nonRefundPayments = payments.filter(
    (payment) => payment.paymentType !== "refund",
  );

  const totalRefunds = sumMoney(refunds.map((payment) => payment.amount));
  const nonRefundPaymentsReceived = sumMoney(
    nonRefundPayments.map((payment) => payment.amount),
  );
  const totalPaymentsReceived = roundMoney(
    nonRefundPaymentsReceived - totalRefunds,
  );
  const totalExpenses = sumMoney(expenses.map((expense) => expense.amount));
  const balanceDue = roundMoney(
    project.quotedAmount - nonRefundPaymentsReceived + totalRefunds,
  );
  const estimatedProfit = roundMoney(
    project.quotedAmount - project.estimatedCostAmount,
  );
  const actualProfitIfFullyPaid = roundMoney(
    project.quotedAmount - totalExpenses,
  );
  const cashPositionNow = roundMoney(totalPaymentsReceived - totalExpenses);
  const marginPercent =
    project.quotedAmount === 0
      ? 0
      : Number(((actualProfitIfFullyPaid / project.quotedAmount) * 100).toFixed(2));

  return {
    totalPaymentsReceived,
    nonRefundPaymentsReceived,
    totalRefunds,
    totalExpenses,
    balanceDue,
    estimatedProfit,
    actualProfitIfFullyPaid,
    cashPositionNow,
    marginPercent,
  };
}
