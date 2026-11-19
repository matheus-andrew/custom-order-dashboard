export const materialUnits = ["meter", "gram", "piece"] as const;

export type MaterialUnit = (typeof materialUnits)[number];

export const materialUnitLabels: Record<MaterialUnit, string> = {
  gram: "gram",
  meter: "meter",
  piece: "piece",
};

export const projectCostingStatuses = ["draft", "approved"] as const;

export type ProjectCostingStatus = (typeof projectCostingStatuses)[number];

export const projectCostingStatusLabels: Record<ProjectCostingStatus, string> = {
  approved: "Approved",
  draft: "Draft",
};

export const draftExpenseStatuses = ["draft", "posted"] as const;

export type DraftExpenseStatus = (typeof draftExpenseStatuses)[number];

export const draftExpenseStatusLabels: Record<DraftExpenseStatus, string> = {
  draft: "Menunggu review",
  posted: "Sudah diposting",
};

export const costingLineStatuses = ["draft", "saved"] as const;

export type CostingLineStatus = (typeof costingLineStatuses)[number];

export const costingLineStatusLabels: Record<CostingLineStatus, string> = {
  draft: "Draft",
  saved: "Tercatat",
};

export const defaultCostLineLabels = [
  "Jasa tukang",
  "Fitter",
  "Finishing",
  "Vendor",
  "Garment bag",
  "Packaging",
] as const;

export type MaterialCostLineInput = {
  lineCost: number;
};

export type CostLineInput = {
  amount: number;
  status?: CostingLineStatus;
};

export type QuotationProjectAmountInput = {
  costLines: CostLineInput[];
  finalQuotedAmount: number;
  materialLines: MaterialCostLineInput[];
  rentMultiplier: number;
  sellMultiplier: number;
  targetMarginPercent: number;
};

export type StockBalanceInput = {
  availableQuantity: number;
  averageUnitCost: number;
};

export type StockPurchaseInput = {
  purchasedQuantity: number;
  totalCost: number;
};

export type ApprovedCostingDraftInput = {
  costLines: Array<{
    amount: number;
    category: string;
    label: string;
    paidTo?: string | null;
  }>;
  materialLines: Array<{
    amount: number;
    materialName: string;
    paidTo?: string | null;
    unit: MaterialUnit;
    usedQuantity: number;
  }>;
};

function roundRupiah(value: number) {
  return Math.round(value);
}

function roundQuantity(value: number) {
  return Number(value.toFixed(3));
}

export function calculateMaterialLineCost({
  unitCost,
  usedQuantity,
}: {
  unitCost: number;
  usedQuantity: number;
}) {
  if (unitCost < 0 || usedQuantity < 0) {
    throw new Error("Unit cost and used quantity must be non-negative.");
  }

  return roundRupiah(unitCost * usedQuantity);
}

export function calculateProjectHpp({
  costLines,
  materialLines,
}: {
  costLines: CostLineInput[];
  materialLines: MaterialCostLineInput[];
}) {
  return [...materialLines.map((line) => line.lineCost), ...costLines.map((line) => line.amount)]
    .reduce((total, amount) => total + roundRupiah(amount), 0);
}

export function calculateSavedProjectHpp({
  costLines,
  materialLines,
}: {
  costLines: CostLineInput[];
  materialLines: Array<MaterialCostLineInput & { status?: CostingLineStatus }>;
}) {
  return calculateProjectHpp({
    costLines: costLines.filter((line) => line.status === "saved"),
    materialLines: materialLines.filter((line) => line.status === "saved"),
  });
}

export function calculateQuotationProjectAmounts({
  costLines,
  finalQuotedAmount,
  materialLines,
  rentMultiplier,
  sellMultiplier,
  targetMarginPercent,
}: QuotationProjectAmountInput) {
  if (costLines.length + materialLines.length === 0) {
    throw new Error("Quotation must have at least one cost line.");
  }

  if (finalQuotedAmount < 0) {
    throw new Error("Final quoted amount must be non-negative.");
  }

  const estimatedCostAmount = calculateProjectHpp({
    costLines,
    materialLines,
  });

  return {
    estimatedCostAmount,
    quotedAmount: roundRupiah(finalQuotedAmount),
    rentSuggestion: calculateMultiplierPrice({
      hpp: estimatedCostAmount,
      multiplier: rentMultiplier,
    }),
    sellSuggestion: calculateMultiplierPrice({
      hpp: estimatedCostAmount,
      multiplier: sellMultiplier,
    }),
    targetMarginPrice: calculateTargetMarginPrice({
      hpp: estimatedCostAmount,
      marginPercent: targetMarginPercent,
    }),
  };
}

export function calculateMultiplierPrice({
  hpp,
  multiplier,
}: {
  hpp: number;
  multiplier: number;
}) {
  if (hpp < 0 || multiplier < 0) {
    throw new Error("HPP and multiplier must be non-negative.");
  }

  return roundRupiah(hpp * multiplier);
}

export function calculateTargetMarginPrice({
  hpp,
  marginPercent,
}: {
  hpp: number;
  marginPercent: number;
}) {
  if (hpp < 0 || marginPercent < 0 || marginPercent >= 100) {
    throw new Error("Margin percent must be at least 0 and less than 100.");
  }

  return roundRupiah(hpp / (1 - marginPercent / 100));
}

export function calculateRemainingQuantity({
  remainingQuantity,
  usedQuantity,
}: {
  remainingQuantity: number;
  usedQuantity: number;
}) {
  if (remainingQuantity < 0 || usedQuantity < 0) {
    throw new Error("Quantities must be non-negative.");
  }

  const nextRemaining = remainingQuantity - usedQuantity;

  if (nextRemaining < 0) {
    throw new Error("Remaining stock is not enough for this usage.");
  }

  return roundQuantity(nextRemaining);
}

export function calculateWeightedAverageStock({
  balance,
  purchase,
}: {
  balance: StockBalanceInput;
  purchase: StockPurchaseInput;
}) {
  if (
    balance.availableQuantity < 0 ||
    balance.averageUnitCost < 0 ||
    purchase.purchasedQuantity <= 0 ||
    purchase.totalCost < 0
  ) {
    throw new Error("Stock quantities and costs must be valid non-negative values.");
  }

  const nextQuantity = balance.availableQuantity + purchase.purchasedQuantity;
  const currentValue = balance.availableQuantity * balance.averageUnitCost;
  const nextAverageUnitCost =
    nextQuantity === 0 ? 0 : (currentValue + purchase.totalCost) / nextQuantity;

  return {
    averageUnitCost: nextAverageUnitCost,
    availableQuantity: roundQuantity(nextQuantity),
    totalValue: roundRupiah(nextQuantity * nextAverageUnitCost),
  };
}

export function recordMaterialUsage({
  balance,
  usedQuantity,
}: {
  balance: StockBalanceInput;
  usedQuantity: number;
}) {
  if (usedQuantity <= 0) {
    throw new Error("Used quantity must be more than zero.");
  }

  const availableQuantity = calculateRemainingQuantity({
    remainingQuantity: balance.availableQuantity,
    usedQuantity,
  });

  return {
    availableQuantity,
    lineCost: calculateMaterialLineCost({
      unitCost: balance.averageUnitCost,
      usedQuantity,
    }),
    unitCostSnapshot: balance.averageUnitCost,
  };
}

export function restoreSavedMaterialUsage({
  balance,
  usedQuantity,
}: {
  balance: StockBalanceInput;
  usedQuantity: number;
}) {
  if (usedQuantity < 0) {
    throw new Error("Used quantity must be non-negative.");
  }

  return {
    ...balance,
    availableQuantity: roundQuantity(balance.availableQuantity + usedQuantity),
  };
}

export function buildDraftExpensesFromApprovedCosting({
  costLines,
  materialLines,
}: ApprovedCostingDraftInput) {
  return [
    ...materialLines.map((line) => ({
      amount: roundRupiah(line.amount),
      category: "materials",
      notes: `Draft bahan dari costing: ${line.materialName} ${line.usedQuantity} ${line.unit}`,
      paidTo: line.paidTo ?? null,
    })),
    ...costLines.map((line) => ({
      amount: roundRupiah(line.amount),
      category: line.category,
      notes: `Draft biaya dari costing: ${line.label}`,
      paidTo: line.paidTo ?? null,
    })),
  ];
}
