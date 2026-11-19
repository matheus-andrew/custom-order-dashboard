"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { paymentTypes } from "@/domain/transaction-types";
import { requireCurrentBusiness } from "@/lib/business-context";
import { parseRupiahInput } from "@/lib/format";
import { createClient } from "@/lib/neon/server";
import { isFinanciallyTrackedProject } from "@/lib/financial-project";

const paymentSchema = z.object({
  amount: z.coerce.number().min(0),
  notes: z.string().optional(),
  paidAt: z.string().min(1),
  paymentMethod: z.string().optional(),
  paymentType: z.enum(paymentTypes),
  projectId: z.string().uuid(),
  returnTo: z.string().optional(),
});

function safeReturnTo(value: string | undefined, fallback: string) {
  if (value?.startsWith("/") && !value.startsWith("//")) {
    return value;
  }

  return fallback;
}

export async function createPaymentAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = paymentSchema.parse({
    amount: parseRupiahInput(formData.get("amount")),
    notes: formData.get("notes"),
    paidAt: formData.get("paidAt"),
    paymentMethod: formData.get("paymentMethod"),
    paymentType: formData.get("paymentType"),
    projectId: formData.get("projectId"),
    returnTo: formData.get("returnTo")?.toString(),
  });
  const ledger = await createClient();
  if (!(await isFinanciallyTrackedProject(ledger, business.id, payload.projectId))) {
    redirect(`/payments/new?error=${encodeURIComponent("Pembayaran hanya bisa dicatat untuk order finansial.")}`);
  }

  const { error } = await ledger.from("payments").insert({
    amount: payload.amount,
    business_id: business.id,
    notes: payload.notes || null,
    paid_at: payload.paidAt,
    payment_method: payload.paymentMethod || null,
    payment_type: payload.paymentType,
    project_id: payload.projectId,
  });

  if (error) {
    redirect(`/payments/new?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/dashboard");
  revalidatePath("/payments");
  revalidatePath(`/projects/${payload.projectId}`);
  redirect(safeReturnTo(payload.returnTo, "/payments"));
}

const updatePaymentSchema = paymentSchema.extend({
  paymentId: z.string().uuid(),
});

export async function updatePaymentAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = updatePaymentSchema.parse({
    amount: parseRupiahInput(formData.get("amount")),
    notes: formData.get("notes"),
    paidAt: formData.get("paidAt"),
    paymentId: formData.get("paymentId"),
    paymentMethod: formData.get("paymentMethod"),
    paymentType: formData.get("paymentType"),
    projectId: formData.get("projectId"),
    returnTo: formData.get("returnTo")?.toString(),
  });
  const ledger = await createClient();
  if (!(await isFinanciallyTrackedProject(ledger, business.id, payload.projectId))) {
    redirect(`/payments/${payload.paymentId}/edit?error=${encodeURIComponent("Pembayaran hanya bisa dicatat untuk order finansial.")}`);
  }

  const { error } = await ledger
    .from("payments")
    .update({
      amount: payload.amount,
      notes: payload.notes || null,
      paid_at: payload.paidAt,
      payment_method: payload.paymentMethod || null,
      payment_type: payload.paymentType,
      project_id: payload.projectId,
    })
    .eq("business_id", business.id)
    .eq("id", payload.paymentId);

  if (error) {
    redirect(
      `/payments/${payload.paymentId}/edit?error=${encodeURIComponent(
        error.message,
      )}`,
    );
  }

  revalidatePath("/dashboard");
  revalidatePath("/payments");
  revalidatePath(`/projects/${payload.projectId}`);
  redirect("/payments");
}
