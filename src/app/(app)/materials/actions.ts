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

export async function createMaterialItemAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = materialItemSchema.parse({
    color: formData.get("color"),
    name: formData.get("name"),
    nextStep: formData.get("nextStep") || undefined,
    notes: formData.get("notes"),
    primaryUnit: formData.get("primaryUnit"),
    skuCode: formData.get("skuCode"),
    widthCm: formData.get("widthCm"),
  });
  const ledger = await createClient();

  const { error } = await ledger.from("material_items").insert({
    business_id: business.id,
    category: "fabric",
    color: payload.color,
    name: payload.name,
    notes: payload.notes || null,
    primary_unit: payload.primaryUnit,
    sku_code: payload.skuCode,
    width_cm: payload.widthCm,
  });

  if (error) {
    const target =
      payload.nextStep === "purchaseStock"
        ? "/materials?createSku=1"
        : "/materials";
    const separator = target.includes("?") ? "&" : "?";
    redirect(`${target}${separator}error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/materials");
  if (payload.nextStep === "purchaseStock") {
    redirect("/materials?purchaseStock=1");
  }

  redirect("/materials");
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
