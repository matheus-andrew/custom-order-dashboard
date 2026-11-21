"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";

const clientSchema = z.object({
  email: z.string().email().optional().or(z.literal("")),
  name: z.string().min(2, "Nama klien wajib diisi."),
  notes: z.string().optional(),
  phone: z.string().optional(),
});

export async function createClientAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const parsed = clientSchema.safeParse({
    email: formData.get("email"),
    name: formData.get("name"),
    notes: formData.get("notes"),
    phone: formData.get("phone"),
  });
  const requestId = z.string().uuid().safeParse(formData.get("requestId"));
  if (!parsed.success || !requestId.success) return { ok: false, error: "Periksa kembali nama dan email klien." };
  const payload = parsed.data;
  const ledger = await createClient();

  const record = {
    id: requestId.data,
    business_id: business.id,
    email: payload.email || null,
    name: payload.name,
    notes: payload.notes || null,
    phone: payload.phone || null,
  };
  const { error } = await ledger.from("clients").insert(record);

  if (error) {
    const existing = await ledger.from("clients").select("id, business_id, name, phone, email, notes")
      .eq("business_id", business.id).eq("id", requestId.data).maybeSingle<typeof record>();
    if (!existing.data || Object.entries(record).some(([key, value]) => existing.data?.[key as keyof typeof record] !== value)) {
      return { ok: false, error: "Klien belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi tanpa mengubah isian." };
    }
  }
  revalidatePath("/clients");
  return { ok: true };
}

const updateClientSchema = clientSchema.extend({
  clientId: z.string().uuid(),
});

export async function updateClientAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const parsed = updateClientSchema.safeParse({
    clientId: formData.get("clientId"),
    email: formData.get("email"),
    name: formData.get("name"),
    notes: formData.get("notes"),
    phone: formData.get("phone"),
  });
  const version = z.string().regex(/^\d+$/).safeParse(formData.get("version"));
  if (!parsed.success || !version.success) return { ok: false, error: "Periksa kembali nama, email, dan versi data klien." };
  const payload = parsed.data;
  const ledger = await createClient();

  const { data, error } = await ledger
    .from("clients")
    .update({
      email: payload.email || null,
      name: payload.name,
      notes: payload.notes || null,
      phone: payload.phone || null,
    })
    .eq("business_id", business.id)
    .eq("id", payload.clientId)
    .eq("xmin", version.data)
    .select("xmin")
    .maybeSingle<{ xmin: string }>();

  if (error) return { ok: false, error: "Klien belum tersimpan. Periksa koneksi dan coba lagi." };
  if (!data) {
    const current = await ledger.from("clients").select("id, name, phone, email, notes, xmin")
      .eq("business_id", business.id).eq("id", payload.clientId)
      .maybeSingle<{ id: string; name: string; phone: string | null; email: string | null; notes: string | null; xmin: string }>();
    if (current.error) return { ok: false, error: "Data terbaru belum dapat dimuat. Periksa koneksi dan coba lagi." };
    return { ok: false, conflict: true, current: current.data ?? undefined,
      error: current.data ? "Klien sudah diubah. Periksa data terbaru sebelum menyimpan." : "Klien tidak lagi tersedia." };
  }

  revalidatePath("/clients");
  revalidatePath(`/clients/${payload.clientId}`);
  return { ok: true, version: data.xmin };
}
