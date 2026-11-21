"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { materialUnits } from "@/domain/project-costing";
import { expenseCategories } from "@/domain/transaction-types";
import { requireCurrentBusiness, requireOwner } from "@/lib/business-context";
import { parseOptionalRupiahInput, parseRupiahInput } from "@/lib/format";
import { createClient } from "@/lib/neon/server";
import { isFinanciallyTrackedProject } from "@/lib/financial-project";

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
  updatedAt: z.string().min(1),
});

const materialLineSchema = z.object({
  costingId: z.string().uuid(),
  description: z.string().optional(),
  manualMaterialName: z.string().trim().min(2).optional(),
  materialItemId: z.string().uuid().optional(),
  materialSource: z.enum(["stock", "manual"]).default("stock"),
  manualUnit: z.enum(materialUnits).optional(),
  unitCostSnapshot: z.coerce.number().min(0).optional(),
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

const projectCostingSectionHash = "#project-costing-section";

function projectPath(projectId: string) {
  return `/projects/${projectId}`;
}

function projectCostingFallback(projectId: string) {
  return `${projectPath(projectId)}${projectCostingSectionHash}`;
}

function redirectWithError(projectId: string, message: string): never {
  redirect(
    `${projectPath(projectId)}?costingError=${encodeURIComponent(
      message,
    )}${projectCostingSectionHash}`,
  );
}

export async function updateProjectCostingAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = costingSchema.parse({
    costingId: formData.get("costingId"),
    manualRentPrice: parseOptionalRupiahInput(formData.get("manualRentPrice")),
    manualSellPrice: parseOptionalRupiahInput(formData.get("manualSellPrice")),
    notes: formData.get("notes"),
    projectId: formData.get("projectId"),
    rentMultiplier: formData.get("rentMultiplier"),
    sellMultiplier: formData.get("sellMultiplier"),
    targetMarginPercent: formData.get("targetMarginPercent"),
    updatedAt: formData.get("updatedAt"),
  });
  const ledger = await createClient();
  if (!(await isFinanciallyTrackedProject(ledger, business.id, payload.projectId))) redirectWithError(payload.projectId, "HPP hanya tersedia untuk order finansial.");
  const fallback = projectPath(payload.projectId);

  const { data, error } = await ledger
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
    .eq("updated_at", payload.updatedAt)
    .is("archived_at", null)
    .select("updated_at")
    .maybeSingle<{ updated_at: string }>();

  if (error) {
    return { ok: false as const, error: "Quotation belum tersimpan. Periksa koneksi dan coba lagi." };
  }
  if (!data) {
    const { data: current, error: currentError } = await ledger.from("project_costings")
      .select("updated_at, manual_rent_price, manual_sell_price, notes, rent_multiplier, sell_multiplier, target_margin_percent")
      .eq("business_id", business.id).eq("id", payload.costingId).is("archived_at", null)
      .maybeSingle<{ updated_at: string; manual_rent_price: number | null; manual_sell_price: number | null; notes: string | null; rent_multiplier: number; sell_multiplier: number; target_margin_percent: number }>();
    if (currentError) return { ok: false as const, error: "Data quotation terbaru belum dapat dimuat. Coba lagi." };
    const sameValues = current
      && Number(current.rent_multiplier) === payload.rentMultiplier
      && Number(current.sell_multiplier) === payload.sellMultiplier
      && Number(current.target_margin_percent) === payload.targetMarginPercent
      && (current.manual_rent_price === null ? payload.manualRentPrice === undefined : Number(current.manual_rent_price) === payload.manualRentPrice)
      && (current.manual_sell_price === null ? payload.manualSellPrice === undefined : Number(current.manual_sell_price) === payload.manualSellPrice)
      && (current.notes ?? "") === (payload.notes ?? "");
    if (sameValues) {
      revalidatePath(fallback);
      revalidatePath("/dashboard");
      revalidatePath("/projects");
      revalidatePath("/reports");
      return { ok: true as const, updatedAt: current.updated_at };
    }
    return {
      ok: false as const,
      conflict: true as const,
      current,
      error: current ? "Quotation sudah diubah. Periksa data terbaru sebelum menyimpan." : "Quotation tidak lagi tersedia.",
    };
  }

  revalidatePath(fallback);
  revalidatePath("/dashboard");
  revalidatePath("/projects");
  revalidatePath("/reports");
  return { ok: true as const, updatedAt: data.updated_at };
}

export async function addCostingMaterialLineAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = materialLineSchema.parse({
    costingId: formData.get("costingId"),
    description: formData.get("description"),
    manualMaterialName: formData.get("manualMaterialName") || undefined,
    materialItemId: formData.get("materialItemId") || undefined,
    materialSource: formData.get("materialSource") || "stock",
    manualUnit: formData.get("manualUnit") || undefined,
    projectId: formData.get("projectId"),
    unitCostSnapshot: parseRupiahInput(formData.get("unitCostSnapshot")),
    usedQuantity: formData.get("usedQuantity"),
  });
  const ledger = await createClient();
  if (!(await isFinanciallyTrackedProject(ledger, business.id, payload.projectId))) redirectWithError(payload.projectId, "HPP hanya tersedia untuk order finansial.");
  const fallback = projectPath(payload.projectId);

  if (payload.materialSource === "manual") {
    if (!payload.manualMaterialName || !payload.manualUnit) {
      redirectWithError(payload.projectId, "Nama dan satuan bahan manual wajib diisi.");
    }

    const { error } = await ledger.from("project_costing_material_lines").insert({
      business_id: business.id,
      costing_id: payload.costingId,
      description: payload.description || null,
      manual_material_name: payload.manualMaterialName,
      material_item_id: null,
      purchase_lot_id: null,
      status: "draft",
      unit: payload.manualUnit,
      unit_cost_snapshot: payload.unitCostSnapshot ?? 0,
      used_quantity: payload.usedQuantity,
    });

    if (error) {
      redirectWithError(payload.projectId, error.message);
    }

    revalidatePath(fallback);
    redirect(projectCostingFallback(payload.projectId));
  }

  if (!payload.materialItemId) {
    redirectWithError(payload.projectId, "SKU bahan wajib dipilih.");
  }

  const { data: material, error: materialError } = await ledger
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

  const { data: balance } = await ledger
    .from("material_stock_balances")
    .select("average_unit_cost")
    .eq("business_id", business.id)
    .eq("material_item_id", payload.materialItemId)
    .maybeSingle<{ average_unit_cost: number }>();

  const { error } = await ledger.from("project_costing_material_lines").insert({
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
  redirect(projectCostingFallback(payload.projectId));
}

export async function addCostingCostLineAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = costLineSchema.parse({
    amount: parseRupiahInput(formData.get("amount")),
    category: formData.get("category"),
    costingId: formData.get("costingId"),
    label: formData.get("label"),
    notes: formData.get("notes"),
    paidTo: formData.get("paidTo"),
    projectId: formData.get("projectId"),
  });
  const ledger = await createClient();
  if (!(await isFinanciallyTrackedProject(ledger, business.id, payload.projectId))) redirectWithError(payload.projectId, "HPP hanya tersedia untuk order finansial.");
  const fallback = projectPath(payload.projectId);

  const { error } = await ledger.from("project_costing_cost_lines").insert({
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
  redirect(projectCostingFallback(payload.projectId));
}

export async function saveProjectMaterialLineAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  requireOwner(business);
  const payload = lineActionSchema.parse({
    lineId: formData.get("lineId"),
    projectId: formData.get("projectId"),
  });
  const ledger = await createClient();
  if (!(await isFinanciallyTrackedProject(ledger, business.id, payload.projectId))) redirectWithError(payload.projectId, "HPP hanya tersedia untuk order finansial.");
  const fallback = projectPath(payload.projectId);

  const { error } = await ledger.rpc("save_project_material_line", {
    target_line_id: payload.lineId,
  });

  if (error) {
    redirectWithError(payload.projectId, error.message);
  }

  revalidatePath("/dashboard");
  revalidatePath("/materials");
  revalidatePath("/reports");
  revalidatePath(fallback);
  redirect(projectCostingFallback(payload.projectId));
}

export async function saveProjectCostLineAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  requireOwner(business);
  const payload = lineActionSchema.parse({
    lineId: formData.get("lineId"),
    projectId: formData.get("projectId"),
  });
  const ledger = await createClient();
  if (!(await isFinanciallyTrackedProject(ledger, business.id, payload.projectId))) redirectWithError(payload.projectId, "HPP hanya tersedia untuk order finansial.");
  const fallback = projectPath(payload.projectId);

  const { error } = await ledger.rpc("save_project_cost_line", {
    target_line_id: payload.lineId,
  });

  if (error) {
    redirectWithError(payload.projectId, error.message);
  }

  revalidatePath("/dashboard");
  revalidatePath("/expenses");
  revalidatePath("/reports");
  revalidatePath(fallback);
  redirect(projectCostingFallback(payload.projectId));
}

export async function deleteProjectMaterialLineAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  requireOwner(business);
  const payload = lineActionSchema.parse({
    lineId: formData.get("lineId"),
    projectId: formData.get("projectId"),
  });
  const ledger = await createClient();
  if (!(await isFinanciallyTrackedProject(ledger, business.id, payload.projectId))) redirectWithError(payload.projectId, "HPP hanya tersedia untuk order finansial.");
  const fallback = projectPath(payload.projectId);

  const { error } = await ledger.rpc("delete_project_material_line", {
    target_line_id: payload.lineId,
  });

  if (error) {
    redirectWithError(payload.projectId, error.message);
  }

  revalidatePath("/dashboard");
  revalidatePath("/materials");
  revalidatePath("/reports");
  revalidatePath(fallback);
  redirect(projectCostingFallback(payload.projectId));
}

export async function deleteProjectCostLineAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  requireOwner(business);
  const payload = lineActionSchema.parse({
    lineId: formData.get("lineId"),
    projectId: formData.get("projectId"),
  });
  const ledger = await createClient();
  if (!(await isFinanciallyTrackedProject(ledger, business.id, payload.projectId))) redirectWithError(payload.projectId, "HPP hanya tersedia untuk order finansial.");
  const fallback = projectPath(payload.projectId);

  const { error } = await ledger.rpc("delete_project_cost_line", {
    target_line_id: payload.lineId,
  });

  if (error) {
    redirectWithError(payload.projectId, error.message);
  }

  revalidatePath("/dashboard");
  revalidatePath("/expenses");
  revalidatePath("/reports");
  revalidatePath(fallback);
  redirect(projectCostingFallback(payload.projectId));
}
