"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { materialUnits } from "@/domain/project-costing";
import { expenseCategories } from "@/domain/transaction-types";
import { requireCurrentBusiness, requireOwner } from "@/lib/business-context";
import { createClient } from "@/lib/supabase/server";

const optionalMoneySchema = z.preprocess(
  (value) => (value === "" || value === null ? undefined : value),
  z.coerce.number().min(0).optional(),
);

const costingSchema = z.object({
  costingId: z.string().uuid(),
  manualRentPrice: optionalMoneySchema,
  manualSellPrice: optionalMoneySchema,
  notes: z.string().optional(),
  projectId: z.string().uuid(),
  rentMultiplier: z.coerce.number().min(0),
  sellMultiplier: z.coerce.number().min(0),
  targetMarginPercent: z.coerce.number().min(0).max(99),
});

const materialLineSchema = z.object({
  costingId: z.string().uuid(),
  description: z.string().optional(),
  materialItemId: z.string().uuid(),
  projectId: z.string().uuid(),
  usedQuantity: z.coerce.number().positive(),
});

const costLineSchema = z.object({
  amount: z.coerce.number().min(0),
  category: z.enum(expenseCategories),
  costingId: z.string().uuid(),
  label: z.string().min(2),
  notes: z.string().optional(),
  paidTo: z.string().optional(),
  projectId: z.string().uuid(),
});

const lineActionSchema = z.object({
  lineId: z.string().uuid(),
  projectId: z.string().uuid(),
});

function projectFallback(projectId: string) {
  return `/projects/${projectId}`;
}

function redirectWithError(projectId: string, message: string): never {
  redirect(`${projectFallback(projectId)}?costingError=${encodeURIComponent(message)}`);
}

export async function updateProjectCostingAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = costingSchema.parse({
    costingId: formData.get("costingId"),
    manualRentPrice: formData.get("manualRentPrice") || "",
    manualSellPrice: formData.get("manualSellPrice") || "",
    notes: formData.get("notes"),
    projectId: formData.get("projectId"),
    rentMultiplier: formData.get("rentMultiplier"),
    sellMultiplier: formData.get("sellMultiplier"),
    targetMarginPercent: formData.get("targetMarginPercent"),
  });
  const supabase = await createClient();
  const fallback = projectFallback(payload.projectId);

  const { error } = await supabase
    .from("project_costings")
    .update({
      manual_rent_price: payload.manualRentPrice ?? null,
      manual_sell_price: payload.manualSellPrice ?? null,
      notes: payload.notes || null,
      rent_multiplier: payload.rentMultiplier,
      sell_multiplier: payload.sellMultiplier,
      target_margin_percent: payload.targetMarginPercent,
    })
    .eq("business_id", business.id)
    .eq("id", payload.costingId)
    .is("archived_at", null);

  if (error) {
    redirectWithError(payload.projectId, error.message);
  }

  revalidatePath(fallback);
  redirect(fallback);
}

export async function addCostingMaterialLineAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = materialLineSchema.parse({
    costingId: formData.get("costingId"),
    description: formData.get("description"),
    materialItemId: formData.get("materialItemId"),
    projectId: formData.get("projectId"),
    usedQuantity: formData.get("usedQuantity"),
  });
  const supabase = await createClient();
  const fallback = projectFallback(payload.projectId);

  const { data: material, error: materialError } = await supabase
    .from("material_items")
    .select("id, primary_unit")
    .eq("business_id", business.id)
    .eq("id", payload.materialItemId)
    .single<{ id: string; primary_unit: (typeof materialUnits)[number] }>();

  if (materialError || !material) {
    redirectWithError(
      payload.projectId,
      materialError?.message ?? "SKU bahan tidak ditemukan.",
    );
  }

  const { data: balance } = await supabase
    .from("material_stock_balances")
    .select("average_unit_cost")
    .eq("business_id", business.id)
    .eq("material_item_id", payload.materialItemId)
    .maybeSingle<{ average_unit_cost: number }>();

  const { error } = await supabase.from("project_costing_material_lines").insert({
    business_id: business.id,
    costing_id: payload.costingId,
    description: payload.description || null,
    material_item_id: payload.materialItemId,
    purchase_lot_id: null,
    status: "draft",
    unit: material.primary_unit,
    unit_cost_snapshot: Number(balance?.average_unit_cost ?? 0),
    used_quantity: payload.usedQuantity,
  });

  if (error) {
    redirectWithError(payload.projectId, error.message);
  }

  revalidatePath(fallback);
  redirect(fallback);
}

export async function addCostingCostLineAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = costLineSchema.parse({
    amount: formData.get("amount"),
    category: formData.get("category"),
    costingId: formData.get("costingId"),
    label: formData.get("label"),
    notes: formData.get("notes"),
    paidTo: formData.get("paidTo"),
    projectId: formData.get("projectId"),
  });
  const supabase = await createClient();
  const fallback = projectFallback(payload.projectId);

  const { error } = await supabase.from("project_costing_cost_lines").insert({
    amount: payload.amount,
    business_id: business.id,
    category: payload.category,
    costing_id: payload.costingId,
    label: payload.label,
    notes: payload.notes || null,
    paid_to: payload.paidTo || null,
    status: "draft",
  });

  if (error) {
    redirectWithError(payload.projectId, error.message);
  }

  revalidatePath(fallback);
  redirect(fallback);
}

export async function saveProjectMaterialLineAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  requireOwner(business);
  const payload = lineActionSchema.parse({
    lineId: formData.get("lineId"),
    projectId: formData.get("projectId"),
  });
  const supabase = await createClient();
  const fallback = projectFallback(payload.projectId);

  const { error } = await supabase.rpc("save_project_material_line", {
    target_line_id: payload.lineId,
  });

  if (error) {
    redirectWithError(payload.projectId, error.message);
  }

  revalidatePath("/dashboard");
  revalidatePath("/materials");
  revalidatePath("/reports");
  revalidatePath(fallback);
  redirect(fallback);
}

export async function saveProjectCostLineAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  requireOwner(business);
  const payload = lineActionSchema.parse({
    lineId: formData.get("lineId"),
    projectId: formData.get("projectId"),
  });
  const supabase = await createClient();
  const fallback = projectFallback(payload.projectId);

  const { error } = await supabase.rpc("save_project_cost_line", {
    target_line_id: payload.lineId,
  });

  if (error) {
    redirectWithError(payload.projectId, error.message);
  }

  revalidatePath("/dashboard");
  revalidatePath("/expenses");
  revalidatePath("/reports");
  revalidatePath(fallback);
  redirect(fallback);
}

export async function deleteProjectMaterialLineAction(formData: FormData) {
  const payload = lineActionSchema.parse({
    lineId: formData.get("lineId"),
    projectId: formData.get("projectId"),
  });
  const supabase = await createClient();
  const fallback = projectFallback(payload.projectId);

  const { error } = await supabase.rpc("delete_project_material_line", {
    target_line_id: payload.lineId,
  });

  if (error) {
    redirectWithError(payload.projectId, error.message);
  }

  revalidatePath("/dashboard");
  revalidatePath("/materials");
  revalidatePath("/reports");
  revalidatePath(fallback);
  redirect(fallback);
}

export async function deleteProjectCostLineAction(formData: FormData) {
  const payload = lineActionSchema.parse({
    lineId: formData.get("lineId"),
    projectId: formData.get("projectId"),
  });
  const supabase = await createClient();
  const fallback = projectFallback(payload.projectId);

  const { error } = await supabase.rpc("delete_project_cost_line", {
    target_line_id: payload.lineId,
  });

  if (error) {
    redirectWithError(payload.projectId, error.message);
  }

  revalidatePath("/dashboard");
  revalidatePath("/expenses");
  revalidatePath("/reports");
  revalidatePath(fallback);
  redirect(fallback);
}
