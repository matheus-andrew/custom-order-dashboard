export const paymentTypes = [
  "deposit",
  "progress",
  "final",
  "adjustment",
  "refund",
] as const;

export type PaymentType = (typeof paymentTypes)[number];

export const paymentTypeLabels: Record<PaymentType, string> = {
  adjustment: "Adjustment",
  deposit: "Deposit",
  final: "Final payment",
  progress: "Progress payment",
  refund: "Refund",
};

export const expenseCategories = [
  "materials",
  "worker",
  "vendor",
  "transport",
  "packaging",
  "revision",
  "other",
] as const;

export type ExpenseCategory = (typeof expenseCategories)[number];

export const expenseCategoryLabels: Record<ExpenseCategory, string> = {
  materials: "Bahan",
  other: "Lainnya",
  packaging: "Packaging",
  revision: "Revisi",
  transport: "Transport",
  vendor: "Vendor",
  worker: "Worker",
};
