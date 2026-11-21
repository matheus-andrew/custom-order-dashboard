"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { expenseCategories } from "@/domain/transaction-types";
import { requireCurrentBusiness } from "@/lib/business-context";
import { parseRupiahInput } from "@/lib/format";
import { createClient } from "@/lib/neon/server";
import { isFinanciallyTrackedProject } from "@/lib/financial-project";
import type { ExpenseEditSnapshot } from "@/domain/transaction-snapshot";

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
  if (value?.startsWith("/") && !value.startsWith("//") && !/[\\\u0000-\u001f]/.test(value)) {
    return value;
  }

  return fallback;
}

export async function createExpenseAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const parsed = expenseSchema.safeParse({
    amount: parseRupiahInput(formData.get("amount")),
    category: formData.get("category"),
    notes: formData.get("notes") || undefined,
    paidTo: formData.get("paidTo") || undefined,
    projectId: formData.get("projectId"),
    returnTo: formData.get("returnTo")?.toString(),
    spentAt: formData.get("spentAt"),
  });
  const requestId = z.string().uuid().safeParse(formData.get("requestId"));
  if (!parsed.success || !requestId.success || !z.string().date().safeParse(parsed.data.spentAt).success || !/\d/.test(String(formData.get("amount") ?? ""))) return { ok: false, error: "Periksa kembali proyek, nominal, dan tanggal pengeluaran." };
  const payload = parsed.data;
  const ledger = await createClient();
  if (!(await isFinanciallyTrackedProject(ledger, business.id, payload.projectId))) {
    return { ok: false, error: "Pengeluaran hanya bisa dicatat untuk order finansial." };
  }

  const record = {
    id: requestId.data,
    amount: payload.amount,
    business_id: business.id,
    category: payload.category,
    notes: payload.notes || null,
    paid_to: payload.paidTo || null,
    project_id: payload.projectId,
    spent_at: payload.spentAt,
  };
  const { error } = await ledger.from("expenses").insert(record);

  if (error) {
    const existing = await ledger.from("expenses").select("id, amount, business_id, category, notes, paid_to, project_id, spent_at")
      .eq("business_id", business.id).eq("id", requestId.data).maybeSingle<typeof record>();
    if (!existing.data || Object.entries(record).some(([key, value]) => existing.data?.[key as keyof typeof record] !== value)) return { ok: false, error: "Pengeluaran belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi tanpa mengubah isian." };
  }

  revalidatePath("/dashboard");
  revalidatePath("/expenses");
  revalidatePath(`/projects/${payload.projectId}`);
  return { ok: true, redirectTo: safeReturnTo(payload.returnTo, "/expenses") };
}

const updateExpenseSchema = expenseSchema.extend({
  expenseId: z.string().uuid(),
});

export async function updateExpenseAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const parsed = updateExpenseSchema.safeParse({
    amount: parseRupiahInput(formData.get("amount")),
    category: formData.get("category"),
    expenseId: formData.get("expenseId"),
    notes: formData.get("notes"),
    paidTo: formData.get("paidTo"),
    projectId: formData.get("projectId"),
    returnTo: formData.get("returnTo")?.toString(),
    spentAt: formData.get("spentAt"),
  });
  const version = z.string().regex(/^\d+$/).safeParse(formData.get("version"));
  if (!parsed.success || !version.success || !z.string().date().safeParse(parsed.data.spentAt).success) return { ok: false, error: "Periksa kembali data pengeluaran dan versinya." };
  const payload = parsed.data;
  const ledger = await createClient();
  if (!(await isFinanciallyTrackedProject(ledger, business.id, payload.projectId))) {
    return { ok: false, error: "Pengeluaran hanya bisa dicatat untuk order finansial." };
  }

  const { data, error } = await ledger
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
    .eq("id", payload.expenseId).eq("xmin", version.data)
    .select("xmin").maybeSingle<{ xmin: string }>();

  if (error) {
    return { ok: false, error: "Pengeluaran belum tersimpan. Periksa koneksi dan coba lagi." };
  }
  if (!data) {
    const current = await ledger.from("expenses").select("id, project_id, category, amount, paid_to, spent_at, notes, xmin")
      .eq("business_id", business.id).eq("id", payload.expenseId).maybeSingle<ExpenseEditSnapshot>();
    if (current.error) return { ok: false, error: "Data terbaru belum dapat dimuat. Coba lagi." };
    return { ok: false, conflict: true, current: current.data ?? undefined, error: current.data ? "Pengeluaran sudah diubah. Periksa data terbaru sebelum menyimpan." : "Pengeluaran tidak lagi tersedia." };
  }

  revalidatePath("/dashboard");
  revalidatePath("/expenses");
  revalidatePath(`/projects/${payload.projectId}`);
  return { ok: true, version: data.xmin };
}
