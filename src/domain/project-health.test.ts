import { describe, expect, it } from "vitest";
import type { ProjectSummary } from "./project-finance";
import { getProjectHealth } from "./project-health";

function summary(overrides: Partial<ProjectSummary> = {}): ProjectSummary {
  return {
    actualProfitIfFullyPaid: 5000000,
    balanceDue: 0,
    cashPositionNow: 5000000,
    estimatedProfit: 5000000,
    marginPercent: 50,
    nonRefundPaymentsReceived: 10000000,
    totalExpenses: 5000000,
    totalPaymentsReceived: 10000000,
    totalRefunds: 0,
    ...overrides,
  };
}

describe("getProjectHealth", () => {
  const today = new Date(2026, 4, 3);

  it("returns healthy for a completed profitable project", () => {
    expect(
      getProjectHealth({
        deadlineDate: "2026-04-30",
        quotedAmount: 10000000,
        status: "completed",
        summary: summary(),
        today,
      }),
    ).toBe("healthy");
  });

  it("returns needs_collection for an active project with balance due", () => {
    expect(
      getProjectHealth({
        deadlineDate: "2026-05-10",
        quotedAmount: 10000000,
        status: "in_production",
        summary: summary({ balanceDue: 2500000 }),
        today,
      }),
    ).toBe("needs_collection");
  });

  it("returns overdue for an active project past deadline", () => {
    expect(
      getProjectHealth({
        deadlineDate: "2026-05-02",
        quotedAmount: 10000000,
        status: "in_production",
        summary: summary({ balanceDue: 2500000 }),
        today,
      }),
    ).toBe("overdue");
  });

  it("returns overspent when expenses are greater than quote", () => {
    expect(
      getProjectHealth({
        deadlineDate: "2026-05-10",
        quotedAmount: 10000000,
        status: "in_production",
        summary: summary({
          actualProfitIfFullyPaid: -1000000,
          marginPercent: -10,
          totalExpenses: 11000000,
        }),
        today,
      }),
    ).toBe("overspent");
  });

  it("returns cancelled for a cancelled project", () => {
    expect(
      getProjectHealth({
        deadlineDate: "2026-05-02",
        quotedAmount: 10000000,
        status: "cancelled",
        summary: summary({
          actualProfitIfFullyPaid: -1000000,
          marginPercent: -10,
          totalExpenses: 11000000,
        }),
        today,
      }),
    ).toBe("cancelled");
  });
});
