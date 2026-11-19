import { describe, expect, it } from "vitest";
import {
  buildDraftExpensesFromApprovedCosting,
  calculateMaterialLineCost,
  calculateMultiplierPrice,
  calculateProjectHpp,
  calculateQuotationProjectAmounts,
  calculateRemainingQuantity,
  calculateSavedProjectHpp,
  calculateTargetMarginPrice,
  calculateWeightedAverageStock,
  recordMaterialUsage,
  restoreSavedMaterialUsage,
} from "./project-costing";

describe("project costing", () => {
  it("costs partial fabric usage from one purchase lot", () => {
    const unitCost = 1_000_000 / 10;

    expect(calculateMaterialLineCost({ unitCost, usedQuantity: 1.5 })).toBe(
      150_000,
    );
    expect(
      calculateRemainingQuantity({
        remainingQuantity: 10,
        usedQuantity: 1.5,
      }),
    ).toBe(8.5);
  });

  it("costs partial bead usage in grams", () => {
    const unitCost = 250_000 / 100;

    expect(calculateMaterialLineCost({ unitCost, usedQuantity: 12.5 })).toBe(
      31_250,
    );
    expect(
      calculateRemainingQuantity({
        remainingQuantity: 100,
        usedQuantity: 12.5,
      }),
    ).toBe(87.5);
  });

  it("adds service and material cost lines into total HPP", () => {
    expect(
      calculateProjectHpp({
        costLines: [{ amount: 400_000 }, { amount: 75_000 }],
        materialLines: [{ lineCost: 150_000 }, { lineCost: 31_250 }],
      }),
    ).toBe(656_250);
  });

  it("calculates multiplier and target-margin quotation prices", () => {
    expect(calculateMultiplierPrice({ hpp: 656_250, multiplier: 3 })).toBe(
      1_968_750,
    );
    expect(
      calculateTargetMarginPrice({ hpp: 656_250, marginPercent: 50 }),
    ).toBe(1_312_500);
  });

  it("turns quotation lines into project estimate, suggestions, and final deal", () => {
    expect(
      calculateQuotationProjectAmounts({
        costLines: [{ amount: 400_000 }],
        finalQuotedAmount: 2_100_000,
        materialLines: [{ lineCost: 250_000 }],
        rentMultiplier: 2,
        sellMultiplier: 3,
        targetMarginPercent: 50,
      }),
    ).toEqual({
      estimatedCostAmount: 650_000,
      quotedAmount: 2_100_000,
      rentSuggestion: 1_300_000,
      sellSuggestion: 1_950_000,
      targetMarginPrice: 1_300_000,
    });
  });

  it("rejects quotation mode without any material or cost line", () => {
    expect(() =>
      calculateQuotationProjectAmounts({
        costLines: [],
        finalQuotedAmount: 1_000_000,
        materialLines: [],
        rentMultiplier: 2,
        sellMultiplier: 3,
        targetMarginPercent: 50,
      }),
    ).toThrow("Quotation must have at least one cost line");
  });

  it("blocks stock usage beyond remaining quantity", () => {
    expect(() =>
      calculateRemainingQuantity({
        remainingQuantity: 1,
        usedQuantity: 1.25,
      }),
    ).toThrow("Remaining stock is not enough");
  });

  it("calculates weighted average stock after multiple purchases", () => {
    const firstPurchase = calculateWeightedAverageStock({
      balance: { availableQuantity: 0, averageUnitCost: 0 },
      purchase: { purchasedQuantity: 10, totalCost: 1_000_000 },
    });

    expect(firstPurchase).toEqual({
      averageUnitCost: 100_000,
      availableQuantity: 10,
      totalValue: 1_000_000,
    });

    const secondPurchase = calculateWeightedAverageStock({
      balance: firstPurchase,
      purchase: { purchasedQuantity: 5, totalCost: 750_000 },
    });

    expect(secondPurchase.availableQuantity).toBe(15);
    expect(secondPurchase.averageUnitCost).toBeCloseTo(116_666.67, 2);
    expect(secondPurchase.totalValue).toBe(1_750_000);
  });

  it("records material usage at current weighted average without changing drafts", () => {
    const balance = { availableQuantity: 15, averageUnitCost: 116_666.6667 };

    const usage = recordMaterialUsage({ balance, usedQuantity: 2 });

    expect(usage.availableQuantity).toBe(13);
    expect(usage.unitCostSnapshot).toBe(116_666.6667);
    expect(usage.lineCost).toBe(233_333);

    expect(
      calculateSavedProjectHpp({
        costLines: [{ amount: 400_000, status: "saved" }],
        materialLines: [
          { lineCost: 233_333, status: "saved" },
          { lineCost: 120_000, status: "draft" },
        ],
      }),
    ).toBe(633_333);
  });

  it("restores saved material usage before applying edits", () => {
    expect(
      restoreSavedMaterialUsage({
        balance: { availableQuantity: 13, averageUnitCost: 116_666.6667 },
        usedQuantity: 2,
      }).availableQuantity,
    ).toBe(15);
  });

  it("builds draft expenses without posting them to reports", () => {
    expect(
      buildDraftExpensesFromApprovedCosting({
        costLines: [
          {
            amount: 400_000,
            category: "worker",
            label: "Jasa tukang",
            paidTo: "Bu Sari",
          },
        ],
        materialLines: [
          {
            amount: 150_000,
            materialName: "Lace utama",
            paidTo: "Toko Bahan A",
            unit: "meter",
            usedQuantity: 1.5,
          },
        ],
      }),
    ).toEqual([
      {
        amount: 150_000,
        category: "materials",
        notes: "Draft bahan dari costing: Lace utama 1.5 meter",
        paidTo: "Toko Bahan A",
      },
      {
        amount: 400_000,
        category: "worker",
        notes: "Draft biaya dari costing: Jasa tukang",
        paidTo: "Bu Sari",
      },
    ]);
  });
});
