import { describe, expect, it } from "vitest";
import { calculateProjectSummary } from "./project-finance";

describe("calculateProjectSummary", () => {
  it("calculates project cashflow and profit from payments and expenses", () => {
    const summary = calculateProjectSummary(
      {
        quotedAmount: 12000000,
        estimatedCostAmount: 7000000,
      },
      [
        { paymentType: "deposit", amount: 4000000 },
        { paymentType: "progress", amount: 3000000 },
        { paymentType: "refund", amount: 500000 },
      ],
      [
        { amount: 2500000 },
        { amount: 1750000 },
        { amount: 750000 },
      ],
    );

    expect(summary).toEqual({
      totalPaymentsReceived: 6500000,
      nonRefundPaymentsReceived: 7000000,
      totalRefunds: 500000,
      totalExpenses: 5000000,
      balanceDue: 5500000,
      estimatedProfit: 5000000,
      actualProfitIfFullyPaid: 7000000,
      cashPositionNow: 1500000,
      marginPercent: 58.33,
    });
  });

  it("returns zero margin when quoted amount is zero", () => {
    const summary = calculateProjectSummary(
      {
        quotedAmount: 0,
        estimatedCostAmount: 0,
      },
      [],
      [],
    );

    expect(summary.marginPercent).toBe(0);
  });
});
