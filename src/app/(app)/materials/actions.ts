"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { materialUnits } from "@/domain/project-costing";
import { requireCurrentBusiness, requireOwner } from "@/lib/business-context";
import { parseRupiahInput } from "@/lib/format";
import { createClient } from "@/lib/neon/server";

const materialItemSchema = z.object({
  color: z.string().min(1),
  name: z.string().min(2),
  nextStep: z.enum(["purchaseStock"]).optional(),
  notes: z.string().optional(),
  primaryUnit: z.enum(materialUnits),
  skuCode: z.string().min(1),
  widthCm: z.coerce.number().positive(),
});

const stockPurchaseSchema = z.object({
  materialItemId: z.string().uuid(),
  notes: z.string().optional(),
  purchasedAt: z.string().min(1),
  purchasedQuantity: z.coerce.number().positive(),
  supplierName: z.string().optional(),
  totalCost: z.coerce.number().min(0),
});

export async function createMaterialItemAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const business = await requireCurrentBusiness();
  const parsed = materialItemSchema.safeParse({
    color: formData.get("color"),
    name: formData.get("name"),
    nextStep: formData.get("nextStep") || undefined,
    notes: formData.get("notes") || undefined,
    primaryUnit: formData.get("primaryUnit"),
    skuCode: formData.get("skuCode"),
    widthCm: formData.get("widthCm"),
  });
  const requestId = z.string().uuid().safeParse(formData.get("requestId"));
  if (!parsed.success || !requestId.success) return { ok: false, error: "Periksa kembali nama, warna, kode, lebar, dan satuan bahan." };
  const payload = parsed.data;
  const ledger = await createClient();

  const record = {
    id: requestId.data,
    business_id: business.id,
    category: "fabric",
    color: payload.color,
    name: payload.name,
    notes: payload.notes || null,
    primary_unit: payload.primaryUnit,
    sku_code: payload.skuCode,
    width_cm: payload.widthCm,
  };
  const { error } = await ledger.from("material_items").insert(record);

  if (error) {
    const existing = await ledger.from("material_items").select("id, business_id, category, color, name, notes, primary_unit, sku_code, width_cm")
      .eq("business_id", business.id).eq("id", requestId.data).maybeSingle<typeof record>();
    if (!existing.data || Object.entries(record).some(([key, value]) => {
      const current = existing.data?.[key as keyof typeof record];
      return key === "width_cm" && current != null ? Number(current) !== Number(value) : current !== value;
    })) return { ok: false, error: "SKU belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi tanpa mengubah isian." };
  }

  revalidatePath("/materials");
  return { ok: true };
}

export async function createStockPurchaseAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  requireOwner(business);
  const payload = stockPurchaseSchema.parse({
    materialItemId: formData.get("materialItemId"),
    notes: formData.get("notes"),
    purchasedAt: formData.get("purchasedAt"),
    purchasedQuantity: formData.get("purchasedQuantity"),
    supplierName: formData.get("supplierName"),
    totalCost: parseRupiahInput(formData.get("totalCost")),
  });
  const ledger = await createClient();

  const { data: item, error: itemError } = await ledger.from("material_items").select("id")
    .eq("business_id", business.id).eq("id", payload.materialItemId).maybeSingle();
  if (itemError || !item) redirect(`/materials?purchaseStock=1&error=${encodeURIComponent("SKU tidak tersedia di bisnis ini.")}`);

  const { error } = await ledger.rpc("record_material_stock_purchase", {
    target_material_item_id: payload.materialItemId,
    target_notes: payload.notes || null,
    target_purchased_at: payload.purchasedAt,
    target_purchased_quantity: payload.purchasedQuantity,
    target_supplier_name: payload.supplierName || null,
    target_total_cost: payload.totalCost,
  });

  if (error) {
    redirect(
      `/materials?purchaseStock=1&error=${encodeURIComponent(error.message)}`,
    );
  }

  revalidatePath("/materials");
  revalidatePath("/reports");
  redirect("/materials");
}

// Enabled only after the idempotent-purchase migration is installed.
export async function createStockPurchaseOnceAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const business = await requireCurrentBusiness();
  requireOwner(business);
  const parsed = stockPurchaseSchema.safeParse({
    materialItemId: formData.get("materialItemId"),
    notes: formData.get("notes") || undefined,
    purchasedAt: formData.get("purchasedAt"),
    purchasedQuantity: formData.get("purchasedQuantity"),
    supplierName: formData.get("supplierName") || undefined,
    totalCost: parseRupiahInput(formData.get("totalCost")),
  });
  const requestId = z.string().uuid().safeParse(formData.get("requestId"));
  if (!parsed.success || !requestId.success || !z.string().date().safeParse(parsed.data.purchasedAt).success) {
    return { ok: false, error: "Periksa kembali SKU, jumlah, biaya, dan tanggal pembelian." };
  }
  const payload = parsed.data;
  const ledger = await createClient();
  const { data: item, error: itemError } = await ledger.from("material_items").select("id")
    .eq("business_id", business.id).eq("id", payload.materialItemId).maybeSingle();
  if (itemError) return { ok: false, error: "SKU belum dapat diperiksa. Periksa koneksi dan coba lagi." };
  if (!item) return { ok: false, error: "SKU tidak tersedia di bisnis ini." };
  const { data, error } = await ledger.rpc("record_material_stock_purchase_once", {
    target_request_id: requestId.data,
    target_material_item_id: payload.materialItemId,
    target_purchased_quantity: payload.purchasedQuantity,
    target_total_cost: payload.totalCost,
    target_supplier_name: payload.supplierName || null,
    target_purchased_at: payload.purchasedAt,
    target_notes: payload.notes || null,
  });
  if (error || !data) return { ok: false, error: "Pembelian belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi tanpa mengubah isian." };
  revalidatePath("/materials");
  revalidatePath("/reports");
  return { ok: true };
}
