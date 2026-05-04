import { describe, expect, it } from "vitest";
import { buildBusinessReport } from "./business-reports";

describe("buildBusinessReport", () => {
  it("summarizes owner report questions from project cashflow", () => {
    const report = buildBusinessReport(
      [
        {
          clientName: "Ayu",
          deadlineDate: "2026-05-20",
          estimatedCostAmount: 7000000,
          id: "project-active",
          name: "Gaun Resepsi Ayu",
          quotedAmount: 12000000,
          status: "in_production",
        },
        {
          clientName: "Rani",
          deadlineDate: "2026-04-25",
          estimatedCostAmount: 5000000,
          id: "project-completed-high",
          name: "Kebaya Rani",
          quotedAmount: 9000000,
          status: "completed",
        },
        {
          clientName: "Maya",
          deadlineDate: "2026-04-28",
          estimatedCostAmount: 4000000,
          id: "project-completed-low",
          name: "Dress Maya",
          quotedAmount: 7000000,
          status: "completed",
        },
      ],
      [
        {
          amount: 4000000,
          paidAt: "2026-05-02",
          paymentType: "deposit",
          projectId: "project-active",
        },
        {
          amount: 1000000,
          paidAt: "2026-05-03",
          paymentType: "progress",
          projectId: "project-active",
        },
        {
          amount: 9000000,
          paidAt: "2026-05-01",
          paymentType: "final",
          projectId: "project-completed-high",
        },
      ],
      [
        {
          amount: 3000000,
          projectId: "project-active",
          spentAt: "2026-05-04",
        },
        {
          amount: 3500000,
          projectId: "project-completed-high",
          spentAt: "2026-04-20",
        },
        {
          amount: 5000000,
          projectId: "project-completed-low",
          spentAt: "2026-04-21",
        },
      ],
      new Date("2026-05-10T00:00:00"),
    );

    expect(report.activeProjectCount).toBe(1);
    expect(report.totalActiveBalanceDue).toBe(7000000);
    expect(report.cashReceivedThisMonthInActiveProjects).toBe(5000000);
    expect(report.expensesThisMonthInActiveProjects).toBe(3000000);
    expect(report.completedProfit).toBe(7500000);
    expect(report.mostProfitableCompletedProject?.name).toBe("Kebaya Rani");
  });

  it("subtracts active refunds from cash received this month", () => {
    const report = buildBusinessReport(
      [
        {
          clientName: "Nadia",
          deadlineDate: null,
          estimatedCostAmount: 2000000,
          id: "active-refund",
          name: "Blazer Nadia",
          quotedAmount: 5000000,
          status: "deposit_paid",
        },
      ],
      [
        {
          amount: 2500000,
          paidAt: "2026-05-02",
          paymentType: "deposit",
          projectId: "active-refund",
        },
        {
          amount: 500000,
          paidAt: "2026-05-03",
          paymentType: "refund",
          projectId: "active-refund",
        },
      ],
      [],
      new Date("2026-05-10T00:00:00"),
    );

    expect(report.cashReceivedThisMonthInActiveProjects).toBe(2000000);
    expect(report.totalActiveBalanceDue).toBe(3000000);
  });
});
