"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { expenseCategories } from "@/domain/transaction-types";
import { requireCurrentBusiness } from "@/lib/business-context";
import { parseRupiahInput } from "@/lib/format";
import { createClient } from "@/lib/neon/server";
import { isFinanciallyTrackedProject } from "@/lib/financial-project";

const expenseSchema = z.object({
  amount: z.coerce.number().min(0),
  category: z.enum(expenseCategories),
  notes: z.string().optional(),
  paidTo: z.string().optional(),
  projectId: z.string().uuid(),
  returnTo: z.string().optional(),
  spentAt: z.string().min(1),
});

function safeReturnTo(value: string | undefined, fallback: string) {
  if (value?.startsWith("/") && !value.startsWith("//")) {
    return value;
  }

  return fallback;
}

export async function createExpenseAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = expenseSchema.parse({
    amount: parseRupiahInput(formData.get("amount")),
    category: formData.get("category"),
    notes: formData.get("notes"),
    paidTo: formData.get("paidTo"),
    projectId: formData.get("projectId"),
    returnTo: formData.get("returnTo")?.toString(),
    spentAt: formData.get("spentAt"),
  });
  const ledger = await createClient();
  if (!(await isFinanciallyTrackedProject(ledger, business.id, payload.projectId))) {
    redirect(`/expenses/new?error=${encodeURIComponent("Pengeluaran hanya bisa dicatat untuk order finansial.")}`);
  }

  const { error } = await ledger.from("expenses").insert({
    amount: payload.amount,
    business_id: business.id,
    category: payload.category,
    notes: payload.notes || null,
    paid_to: payload.paidTo || null,
    project_id: payload.projectId,
    spent_at: payload.spentAt,
  });

  if (error) {
    redirect(`/expenses/new?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/dashboard");
  revalidatePath("/expenses");
  revalidatePath(`/projects/${payload.projectId}`);
  redirect(safeReturnTo(payload.returnTo, "/expenses"));
}

const updateExpenseSchema = expenseSchema.extend({
  expenseId: z.string().uuid(),
});

export async function updateExpenseAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = updateExpenseSchema.parse({
    amount: parseRupiahInput(formData.get("amount")),
    category: formData.get("category"),
    expenseId: formData.get("expenseId"),
    notes: formData.get("notes"),
    paidTo: formData.get("paidTo"),
    projectId: formData.get("projectId"),
    returnTo: formData.get("returnTo")?.toString(),
    spentAt: formData.get("spentAt"),
  });
  const ledger = await createClient();
  if (!(await isFinanciallyTrackedProject(ledger, business.id, payload.projectId))) {
    redirect(`/expenses/${payload.expenseId}/edit?error=${encodeURIComponent("Pengeluaran hanya bisa dicatat untuk order finansial.")}`);
  }

  const { error } = await ledger
    .from("expenses")
    .update({
      amount: payload.amount,
      category: payload.category,
      notes: payload.notes || null,
      paid_to: payload.paidTo || null,
      project_id: payload.projectId,
      spent_at: payload.spentAt,
    })
    .eq("business_id", business.id)
    .eq("id", payload.expenseId);

  if (error) {
    redirect(
      `/expenses/${payload.expenseId}/edit?error=${encodeURIComponent(
        error.message,
      )}`,
    );
  }

  revalidatePath("/dashboard");
  revalidatePath("/expenses");
  revalidatePath(`/projects/${payload.projectId}`);
  redirect("/expenses");
}
