"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { paymentTypes } from "@/domain/transaction-types";
import { requireCurrentBusiness } from "@/lib/business-context";
import { parseRupiahInput } from "@/lib/format";
import { createClient } from "@/lib/neon/server";
import { isFinanciallyTrackedProject } from "@/lib/financial-project";
import type { PaymentEditSnapshot } from "@/domain/transaction-snapshot";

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
  if (value?.startsWith("/") && !value.startsWith("//") && !/[\\\u0000-\u001f]/.test(value)) {
    return value;
  }

  return fallback;
}

export async function createPaymentAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const parsed = paymentSchema.safeParse({
    amount: parseRupiahInput(formData.get("amount")),
    notes: formData.get("notes") || undefined,
    paidAt: formData.get("paidAt"),
    paymentMethod: formData.get("paymentMethod") || undefined,
    paymentType: formData.get("paymentType"),
    projectId: formData.get("projectId"),
    returnTo: formData.get("returnTo")?.toString(),
  });
  const requestId = z.string().uuid().safeParse(formData.get("requestId"));
  if (!parsed.success || !requestId.success || !z.string().date().safeParse(parsed.data.paidAt).success || !/\d/.test(String(formData.get("amount") ?? ""))) return { ok: false, error: "Periksa kembali proyek, nominal, dan tanggal pembayaran." };
  const payload = parsed.data;
  const ledger = await createClient();
  if (!(await isFinanciallyTrackedProject(ledger, business.id, payload.projectId))) {
    return { ok: false, error: "Pembayaran hanya bisa dicatat untuk order finansial." };
  }

  const record = {
    id: requestId.data,
    amount: payload.amount,
    business_id: business.id,
    notes: payload.notes || null,
    paid_at: payload.paidAt,
    payment_method: payload.paymentMethod || null,
    payment_type: payload.paymentType,
    project_id: payload.projectId,
  };
  const { error } = await ledger.from("payments").insert(record);

  if (error) {
    const existing = await ledger.from("payments").select("id, amount, business_id, notes, paid_at, payment_method, payment_type, project_id")
      .eq("business_id", business.id).eq("id", requestId.data).maybeSingle<typeof record>();
    if (!existing.data || Object.entries(record).some(([key, value]) => existing.data?.[key as keyof typeof record] !== value)) return { ok: false, error: "Pembayaran belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi tanpa mengubah isian." };
  }

  revalidatePath("/dashboard");
  revalidatePath("/payments");
  revalidatePath(`/projects/${payload.projectId}`);
  return { ok: true, redirectTo: safeReturnTo(payload.returnTo, "/payments") };
}

const updatePaymentSchema = paymentSchema.extend({
  paymentId: z.string().uuid(),
});

export async function updatePaymentAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const parsed = updatePaymentSchema.safeParse({
    amount: parseRupiahInput(formData.get("amount")),
    notes: formData.get("notes"),
    paidAt: formData.get("paidAt"),
    paymentId: formData.get("paymentId"),
    paymentMethod: formData.get("paymentMethod"),
    paymentType: formData.get("paymentType"),
    projectId: formData.get("projectId"),
    returnTo: formData.get("returnTo")?.toString(),
  });
  const version = z.string().regex(/^\d+$/).safeParse(formData.get("version"));
  if (!parsed.success || !version.success || !z.string().date().safeParse(parsed.data.paidAt).success) return { ok: false, error: "Periksa kembali data pembayaran dan versinya." };
  const payload = parsed.data;
  const ledger = await createClient();
  if (!(await isFinanciallyTrackedProject(ledger, business.id, payload.projectId))) {
    return { ok: false, error: "Pembayaran hanya bisa dicatat untuk order finansial." };
  }

  const { data, error } = await ledger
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
    .eq("id", payload.paymentId).eq("xmin", version.data)
    .select("xmin").maybeSingle<{ xmin: string }>();

  if (error) {
    return { ok: false, error: "Pembayaran belum tersimpan. Periksa koneksi dan coba lagi." };
  }
  if (!data) {
    const current = await ledger.from("payments").select("id, project_id, payment_type, amount, payment_method, paid_at, notes, xmin")
      .eq("business_id", business.id).eq("id", payload.paymentId).maybeSingle<PaymentEditSnapshot>();
    if (current.error) return { ok: false, error: "Data terbaru belum dapat dimuat. Coba lagi." };
    return { ok: false, conflict: true, current: current.data ?? undefined, error: current.data ? "Pembayaran sudah diubah. Periksa data terbaru sebelum menyimpan." : "Pembayaran tidak lagi tersedia." };
  }

  revalidatePath("/dashboard");
  revalidatePath("/payments");
  revalidatePath(`/projects/${payload.projectId}`);
  return { ok: true, version: data.xmin };
}
