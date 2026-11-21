import type { ExpenseCategory, PaymentType } from "@/domain/transaction-types";

export type PaymentSnapshot = Array<{
  amount: number; id: string; paid_at: string; payment_method: string | null;
  payment_type: PaymentType; projects: { name: string } | null;
}>;

export type ExpenseSnapshot = Array<{
  amount: number; category: ExpenseCategory; id: string; paid_to: string | null;
  projects: { name: string } | null; spent_at: string;
}>;

export type PaymentEditSnapshot = { id: string; project_id: string; payment_type: PaymentType; amount: number; payment_method: string | null; paid_at: string; notes: string | null; xmin: string };
export type ExpenseEditSnapshot = { id: string; project_id: string; category: ExpenseCategory; amount: number; paid_to: string | null; spent_at: string; notes: string | null; xmin: string };
