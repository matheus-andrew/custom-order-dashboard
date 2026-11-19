"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defaultProjectTasks } from "@/domain/atelier-workflow";
import {
  calculateMaterialLineCost,
  calculateQuotationProjectAmounts,
  materialUnits,
  type MaterialUnit,
} from "@/domain/project-costing";
import { projectStatuses } from "@/domain/project-status";
import { expenseCategories } from "@/domain/transaction-types";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";

const estimationModes = ["manual", "quotation"] as const;

const projectSchema = z.object({
  clientId: z.string().uuid(),
  deadlineDate: z.string().optional(),
  estimatedCostAmount: z.coerce.number().min(0).optional(),
  estimationMode: z.enum(estimationModes).default("manual"),
  name: z.string().min(2),
  notes: z.string().optional(),
  projectType: z.string().optional(),
  quotationPayload: z.string().optional(),
  quotedAmount: z.coerce.number().min(0).optional(),
  status: z.enum(projectStatuses),
});

const quotationPayloadSchema = z.object({
  costLines: z.array(
    z.object({
      amount: z.coerce.number().min(0),
      category: z.enum(expenseCategories),
      label: z.string().min(2),
      notes: z.string().optional(),
      paidTo: z.string().optional(),
    }),
  ),
  finalQuotedAmount: z.coerce.number().min(0),
  materialLines: z.array(
    z.discriminatedUnion("source", [
      z.object({
        description: z.string().optional(),
        materialItemId: z.string().uuid(),
        source: z.literal("stock"),
        usedQuantity: z.coerce.number().positive(),
      }),
      z.object({
        description: z.string().optional(),
        manualMaterialName: z.string().trim().min(2),
        source: z.literal("manual"),
        unit: z.enum(materialUnits),
        unitCostSnapshot: z.coerce.number().min(0),
        usedQuantity: z.coerce.number().positive(),
      }),
    ]),
  ),
  notes: z.string().optional(),
  rentMultiplier: z.coerce.number().min(0),
  sellMultiplier: z.coerce.number().min(0),
  targetMarginPercent: z.coerce.number().min(0).max(99),
});

type QuotationPayload = z.infer<typeof quotationPayloadSchema>;

type PreparedQuotation = {
  costLines: Array<{
    amount: number;
    category: (typeof expenseCategories)[number];
    label: string;
    notes?: string;
    paidTo?: string;
  }>;
  estimatedCostAmount: number;
  materialLines: Array<{
    description?: string;
    manualMaterialName?: string;
    materialItemId: string | null;
    unit: MaterialUnit;
    unitCostSnapshot: number;
    usedQuantity: number;
  }>;
  payload: QuotationPayload;
  quotedAmount: number;
};

type SavedQuotationLines = {
  costLines?: Array<{ amount: number }>;
  materialLines?: Array<{ lineCost: number }>;
};

function redirectWithError(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

function parseQuotationPayload(value: string | undefined) {
  if (!value) {
    throw new Error("Data quotation belum diisi.");
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error("Data quotation tidak valid.");
  }

  const result = quotationPayloadSchema.safeParse(parsed);

  if (!result.success) {
    throw new Error("Data quotation tidak valid.");
  }

  return result.data;
}

async function prepareQuotation({
  businessId,
  payload,
  savedLines = {},
  ledger,
}: {
  businessId: string;
  payload: QuotationPayload;
  savedLines?: SavedQuotationLines;
  // The project uses an untyped Supabase client, so keep this helper local.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ledger: any;
}): Promise<PreparedQuotation> {
  const draftLineCount = payload.materialLines.length + payload.costLines.length;
  const savedLineCount =
    (savedLines.materialLines?.length ?? 0) + (savedLines.costLines?.length ?? 0);

  if (draftLineCount + savedLineCount === 0) {
    throw new Error("Quotation wajib punya minimal satu line bahan atau biaya.");
  }

  const materialIds = Array.from(
    new Set(
      payload.materialLines
        .filter((line) => line.source === "stock")
        .map((line) => line.materialItemId),
    ),
  );
  const balanceByMaterialId = new Map<
    string,
    { average_unit_cost: number; material_item_id: string; unit: MaterialUnit }
  >();

  if (materialIds.length > 0) {
    const { data: balances, error } = await ledger
      .from("material_stock_balances")
      .select("material_item_id, unit, average_unit_cost")
      .eq("business_id", businessId)
      .in("material_item_id", materialIds);

    if (error) {
      throw new Error(error.message);
    }

    for (const balance of (balances ?? []) as Array<{
      average_unit_cost: number;
      material_item_id: string;
      unit: MaterialUnit;
    }>) {
      if (!materialUnits.includes(balance.unit)) {
        throw new Error("Unit SKU bahan tidak valid.");
      }

      balanceByMaterialId.set(balance.material_item_id, balance);
    }

    const missingMaterial = materialIds.find(
      (materialId) => !balanceByMaterialId.has(materialId),
    );

    if (missingMaterial) {
      throw new Error("SKU bahan tidak ditemukan atau belum punya stock balance.");
    }
  }

  const materialLines = payload.materialLines.map((line) => {
    if (line.source === "manual") {
      return {
        description: line.description,
        manualMaterialName: line.manualMaterialName,
        materialItemId: null,
        unit: line.unit,
        unitCostSnapshot: line.unitCostSnapshot,
        usedQuantity: line.usedQuantity,
      };
    }

    const balance = balanceByMaterialId.get(line.materialItemId);

    if (!balance) {
      throw new Error("SKU bahan tidak ditemukan atau belum punya stock balance.");
    }

    return {
      description: line.description,
      materialItemId: line.materialItemId,
      unit: balance.unit,
      unitCostSnapshot: Number(balance.average_unit_cost),
      usedQuantity: line.usedQuantity,
    };
  });
  const materialCostInputs = [
    ...(savedLines.materialLines ?? []).map((line) => ({
      lineCost: Number(line.lineCost),
    })),
    ...materialLines.map((line) => ({
      lineCost: calculateMaterialLineCost({
        unitCost: line.unitCostSnapshot,
        usedQuantity: line.usedQuantity,
      }),
    })),
  ];
  const costInputs = [
    ...(savedLines.costLines ?? []).map((line) => ({ amount: Number(line.amount) })),
    ...payload.costLines.map((line) => ({ amount: Number(line.amount) })),
  ];
  const amounts = calculateQuotationProjectAmounts({
    costLines: costInputs,
    finalQuotedAmount: payload.finalQuotedAmount,
    materialLines: materialCostInputs,
    rentMultiplier: payload.rentMultiplier,
    sellMultiplier: payload.sellMultiplier,
    targetMarginPercent: payload.targetMarginPercent,
  });

  return {
    costLines: payload.costLines,
    estimatedCostAmount: amounts.estimatedCostAmount,
    materialLines,
    payload,
    quotedAmount: amounts.quotedAmount,
  };
}

async function createProjectCosting({
  businessId,
  prepared,
  projectId,
  projectName,
  ledger,
}: {
  businessId: string;
  prepared: PreparedQuotation;
  projectId: string;
  projectName: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ledger: any;
}) {
  const { data: costing, error: costingError } = await ledger
    .from("project_costings")
    .insert({
      business_id: businessId,
      notes: prepared.payload.notes || null,
      project_id: projectId,
      rent_multiplier: prepared.payload.rentMultiplier,
      sell_multiplier: prepared.payload.sellMultiplier,
      status: "draft",
      target_margin_percent: prepared.payload.targetMarginPercent,
      title: `Quotation ${projectName}`,
    })
    .select("id")
    .single();

  if (costingError || !costing) {
    throw new Error(costingError?.message ?? "Quotation proyek gagal dibuat.");
  }

  await replaceDraftQuotationLines({
    businessId,
    costingId: (costing as { id: string }).id,
    prepared,
    ledger,
  });
}

async function replaceDraftQuotationLines({
  businessId,
  costingId,
  prepared,
  ledger,
}: {
  businessId: string;
  costingId: string;
  prepared: PreparedQuotation;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ledger: any;
}) {
  const { error: deleteMaterialError } = await ledger
    .from("project_costing_material_lines")
    .delete()
    .eq("business_id", businessId)
    .eq("costing_id", costingId)
    .eq("status", "draft");

  if (deleteMaterialError) {
    throw new Error(deleteMaterialError.message);
  }

  const { error: deleteCostError } = await ledger
    .from("project_costing_cost_lines")
    .delete()
    .eq("business_id", businessId)
    .eq("costing_id", costingId)
    .eq("status", "draft");

  if (deleteCostError) {
    throw new Error(deleteCostError.message);
  }

  if (prepared.materialLines.length > 0) {
    const { error } = await ledger.from("project_costing_material_lines").insert(
      prepared.materialLines.map((line) => ({
      business_id: businessId,
      costing_id: costingId,
      description: line.description || null,
      manual_material_name: line.manualMaterialName || null,
      material_item_id: line.materialItemId,
      purchase_lot_id: null,
      status: "draft",
        unit: line.unit,
        unit_cost_snapshot: line.unitCostSnapshot,
        used_quantity: line.usedQuantity,
      })),
    );

    if (error) {
      throw new Error(error.message);
    }
  }

  if (prepared.costLines.length > 0) {
    const { error } = await ledger.from("project_costing_cost_lines").insert(
      prepared.costLines.map((line) => ({
        amount: line.amount,
        business_id: businessId,
        category: line.category,
        costing_id: costingId,
        label: line.label,
        notes: line.notes || null,
        paid_to: line.paidTo || null,
        status: "draft",
      })),
    );

    if (error) {
      throw new Error(error.message);
    }
  }
}

export async function createProjectAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const parsedProject = projectSchema.safeParse({
    clientId: formData.get("clientId"),
    deadlineDate: formData.get("deadlineDate"),
    estimatedCostAmount: formData.get("estimatedCostAmount"),
    estimationMode: formData.get("estimationMode") || "manual",
    name: formData.get("name"),
    notes: formData.get("notes"),
    projectType: formData.get("projectType"),
    quotationPayload: formData.get("quotationPayload"),
    quotedAmount: formData.get("quotedAmount"),
    status: formData.get("status"),
  });

  if (!parsedProject.success) {
    redirectWithError("/projects/new", "Data proyek belum lengkap.");
  }

  const payload = parsedProject.data;
  const ledger = await createClient();
  let quotedAmount = payload.quotedAmount ?? 0;
  let estimatedCostAmount = payload.estimatedCostAmount ?? 0;
  let preparedQuotation: PreparedQuotation | null = null;

  if (payload.estimationMode === "quotation") {
    try {
      preparedQuotation = await prepareQuotation({
        businessId: business.id,
        payload: parseQuotationPayload(payload.quotationPayload),
        ledger,
      });
      quotedAmount = preparedQuotation.quotedAmount;
      estimatedCostAmount = preparedQuotation.estimatedCostAmount;
    } catch (error) {
      redirectWithError(
        "/projects/new",
        error instanceof Error ? error.message : "Quotation tidak valid.",
      );
    }
  }

  const { data: createdProject, error } = await ledger
    .from("projects")
    .insert({
      business_id: business.id,
      client_id: payload.clientId,
      deadline_date: payload.deadlineDate || null,
      estimated_cost_amount: estimatedCostAmount,
      name: payload.name,
      notes: payload.notes || null,
      project_type: payload.projectType || null,
      quoted_amount: quotedAmount,
      status: payload.status,
    })
    .select("id")
    .single<{ id: string }>();

  if (error) {
    redirect(`/projects/new?error=${encodeURIComponent(error.message)}`);
  }

  if (createdProject) {
    const { error: tasksError } = await ledger.from("project_tasks").insert(
      defaultProjectTasks.map((title, index) => ({
        business_id: business.id,
        project_id: createdProject.id,
        sort_order: index + 1,
        title,
      })),
    );

    if (tasksError) {
      redirect(`/projects/new?error=${encodeURIComponent(tasksError.message)}`);
    }

    if (preparedQuotation) {
      try {
        await createProjectCosting({
          businessId: business.id,
          prepared: preparedQuotation,
          projectId: createdProject.id,
          projectName: payload.name,
          ledger,
        });
      } catch (quotationError) {
        redirectWithError(
          "/projects/new",
          quotationError instanceof Error
            ? quotationError.message
            : "Quotation proyek gagal disimpan.",
        );
      }
    }
  }

  redirect("/projects");
}

const updateProjectSchema = z.object({
  deadlineDate: z.string().optional(),
  estimatedCostAmount: z.coerce.number().min(0).optional(),
  estimationMode: z.enum(estimationModes).default("manual"),
  name: z.string().min(2),
  notes: z.string().optional(),
  projectId: z.string().uuid(),
  projectType: z.string().optional(),
  quotationPayload: z.string().optional(),
  quotedAmount: z.coerce.number().min(0).optional(),
  status: z.enum(projectStatuses),
});

export async function updateProjectAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const parsedProject = updateProjectSchema.safeParse({
    deadlineDate: formData.get("deadlineDate"),
    estimatedCostAmount: formData.get("estimatedCostAmount"),
    estimationMode: formData.get("estimationMode") || "manual",
    name: formData.get("name"),
    notes: formData.get("notes"),
    projectId: formData.get("projectId"),
    projectType: formData.get("projectType"),
    quotationPayload: formData.get("quotationPayload"),
    quotedAmount: formData.get("quotedAmount"),
    status: formData.get("status"),
  });

  if (!parsedProject.success) {
    redirectWithError("/projects", "Data proyek belum lengkap.");
  }

  const payload = parsedProject.data;
  const ledger = await createClient();
  let quotedAmount = payload.quotedAmount ?? 0;
  let estimatedCostAmount = payload.estimatedCostAmount ?? 0;
  let preparedQuotation: PreparedQuotation | null = null;
  let costingId: string | null = null;

  if (payload.estimationMode === "quotation") {
    try {
      const { data: ensuredCostingId, error: ensureCostingError } =
        await ledger.rpc("ensure_project_costing", {
          target_project_id: payload.projectId,
        });

      if (ensureCostingError || !ensuredCostingId) {
        throw new Error(
          ensureCostingError?.message ?? "Quotation proyek tidak ditemukan.",
        );
      }

      costingId = String(ensuredCostingId);

      const [
        { data: savedMaterialLines, error: savedMaterialError },
        { data: savedCostLines, error: savedCostError },
      ] = await Promise.all([
        ledger
          .from("project_costing_material_lines")
          .select("line_cost")
          .eq("business_id", business.id)
          .eq("costing_id", costingId)
          .eq("status", "saved")
          .returns<Array<{ line_cost: number }>>(),
        ledger
          .from("project_costing_cost_lines")
          .select("amount")
          .eq("business_id", business.id)
          .eq("costing_id", costingId)
          .eq("status", "saved")
          .returns<Array<{ amount: number }>>(),
      ]);

      if (savedMaterialError || savedCostError) {
        throw new Error(
          savedMaterialError?.message ?? savedCostError?.message ?? "Quotation gagal dibaca.",
        );
      }

      preparedQuotation = await prepareQuotation({
        businessId: business.id,
        payload: parseQuotationPayload(payload.quotationPayload),
        savedLines: {
          costLines: (savedCostLines ?? []).map((line) => ({
            amount: Number(line.amount),
          })),
          materialLines: (savedMaterialLines ?? []).map((line) => ({
            lineCost: Number(line.line_cost),
          })),
        },
        ledger,
      });
      quotedAmount = preparedQuotation.quotedAmount;
      estimatedCostAmount = preparedQuotation.estimatedCostAmount;
    } catch (error) {
      redirectWithError(
        `/projects/${payload.projectId}/edit`,
        error instanceof Error ? error.message : "Quotation tidak valid.",
      );
    }
  }

  const deliveredAt = payload.status === "delivered" ? new Date().toISOString() : null;
  const completedAt = payload.status === "completed" ? new Date().toISOString() : null;

  const { error } = await ledger
    .from("projects")
    .update({
      completed_at: completedAt,
      deadline_date: payload.deadlineDate || null,
      delivered_at: deliveredAt,
      estimated_cost_amount: estimatedCostAmount,
      name: payload.name,
      notes: payload.notes || null,
      project_type: payload.projectType || null,
      quoted_amount: quotedAmount,
      status: payload.status,
    })
    .eq("business_id", business.id)
    .eq("id", payload.projectId);

  if (error) {
    redirect(
      `/projects/${payload.projectId}/edit?error=${encodeURIComponent(
        error.message,
      )}`,
    );
  }

  if (preparedQuotation && costingId) {
    const { error: costingError } = await ledger
      .from("project_costings")
      .update({
        notes: preparedQuotation.payload.notes || null,
        rent_multiplier: preparedQuotation.payload.rentMultiplier,
        sell_multiplier: preparedQuotation.payload.sellMultiplier,
        target_margin_percent: preparedQuotation.payload.targetMarginPercent,
      })
      .eq("business_id", business.id)
      .eq("id", costingId)
      .is("archived_at", null);

    if (costingError) {
      redirectWithError(`/projects/${payload.projectId}/edit`, costingError.message);
    }

    try {
      await replaceDraftQuotationLines({
        businessId: business.id,
        costingId,
        prepared: preparedQuotation,
        ledger,
      });
    } catch (quotationError) {
      redirectWithError(
        `/projects/${payload.projectId}/edit`,
        quotationError instanceof Error
          ? quotationError.message
          : "Quotation proyek gagal disimpan.",
      );
    }
  }

  revalidatePath("/dashboard");
  revalidatePath("/projects");
  revalidatePath(`/projects/${payload.projectId}`);
  redirect(`/projects/${payload.projectId}`);
}
