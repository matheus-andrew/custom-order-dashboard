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
import { createClient, getLedgerAccess } from "@/lib/neon/server";
import { withProfileTransaction } from "@/lib/neon/database";

const estimationModes = ["manual", "quotation"] as const;

const projectSchema = z.object({
  requestId: z.string().uuid(),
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

class ProjectCreateValidationError extends Error {}

type SavedQuotationLines = {
  costLines?: Array<{ amount: number }>;
  materialLines?: Array<{ lineCost: number }>;
};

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
  stockBalances,
}: {
  businessId: string;
  payload: QuotationPayload;
  savedLines?: SavedQuotationLines;
  stockBalances?: Array<{ average_unit_cost: number; material_item_id: string; unit: MaterialUnit }>;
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
  let resolvedBalances = stockBalances;

  if (materialIds.length > 0 && !resolvedBalances) {
    const { data: balances, error } = await ledger
      .from("material_stock_balances")
      .select("material_item_id, unit, average_unit_cost")
      .eq("business_id", businessId)
      .in("material_item_id", materialIds);

    if (error) {
      throw new Error(error.message);
    }

    resolvedBalances = (balances ?? []) as Array<{
      average_unit_cost: number;
      material_item_id: string;
      unit: MaterialUnit;
    }>;
  }

  if (materialIds.length > 0) {
    for (const balance of resolvedBalances ?? []) {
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

export async function createProjectAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const parsedProject = projectSchema.safeParse({
    requestId: formData.get("requestId"),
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
    return { ok: false as const, error: "Data proyek belum lengkap." };
  }

  const payload = parsedProject.data;
  const ledger = await createClient();
  const quotationDraft = payload.estimationMode === "quotation"
    ? (() => {
        try { return parseQuotationPayload(payload.quotationPayload); }
        catch (error) { return error instanceof Error ? error : new Error("Quotation tidak valid."); }
      })()
    : null;
  if (quotationDraft instanceof Error) return { ok: false as const, error: quotationDraft.message };
  let preparedQuotation: PreparedQuotation | null = null;
  let quotedAmount = payload.quotedAmount ?? 0;
  let estimatedCostAmount = payload.estimatedCostAmount ?? 0;

  const access = await getLedgerAccess();
  if ("redirectTo" in access) redirect(access.redirectTo);

  let existingProjectId: string | null = null;
  try {
    await withProfileTransaction(access.profileId, async (database) => {
      const existing = await database.query(
        "select id from public.projects where id = $1 and business_id = $2",
        [payload.requestId, business.id],
      );
      if (existing.rows.length) {
        existingProjectId = existing.rows[0].id as string;
        return;
      }
      // Check the client in the selected business as well as relying on RLS.
      const client = await database.query(
        "select id from public.clients where id = $1 and business_id = $2",
        [payload.clientId, business.id],
      );
      if (!client.rows.length) throw new ProjectCreateValidationError("Klien tidak ditemukan.");
      if (quotationDraft) {
        const materialIds = Array.from(new Set(quotationDraft.materialLines
          .filter((line) => line.source === "stock")
          .map((line) => line.materialItemId)));
        const balances = materialIds.length
          ? (await database.query(
              `select material_item_id, unit, average_unit_cost
               from public.material_stock_balances
               where business_id = $1 and material_item_id = any($2::uuid[])
               for share`, [business.id, materialIds],
            )).rows as Array<{ average_unit_cost: number; material_item_id: string; unit: MaterialUnit }>
          : [];
        preparedQuotation = await prepareQuotation({
          businessId: business.id, payload: quotationDraft, ledger, stockBalances: balances,
        });
        quotedAmount = preparedQuotation.quotedAmount;
        estimatedCostAmount = preparedQuotation.estimatedCostAmount;
      }
      const result = await database.query(
        `insert into public.projects
          (id, business_id, client_id, deadline_date, estimated_cost_amount, name,
           notes, project_type, quoted_amount, status)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
        [payload.requestId, business.id, payload.clientId, payload.deadlineDate || null,
          estimatedCostAmount, payload.name, payload.notes || null,
          payload.projectType || null, quotedAmount, payload.status],
      );
      const projectId = result.rows[0].id as string;
      for (const [index, title] of defaultProjectTasks.entries()) {
        await database.query(
          "insert into public.project_tasks (business_id, project_id, sort_order, title) values ($1,$2,$3,$4)",
          [business.id, projectId, index + 1, title],
        );
      }
      if (preparedQuotation) {
        const quotation = preparedQuotation;
        const costing = await database.query(
          `insert into public.project_costings
            (business_id, notes, project_id, rent_multiplier, sell_multiplier, status, target_margin_percent, title)
           values ($1,$2,$3,$4,$5,'draft',$6,$7) returning id`,
          [business.id, quotation.payload.notes || null, projectId,
            quotation.payload.rentMultiplier, quotation.payload.sellMultiplier,
            quotation.payload.targetMarginPercent, `Quotation ${payload.name}`],
        );
        const costingId = costing.rows[0].id as string;
        for (const line of quotation.materialLines) {
          await database.query(
            `insert into public.project_costing_material_lines
              (business_id, costing_id, description, manual_material_name, material_item_id,
               purchase_lot_id, status, unit, unit_cost_snapshot, used_quantity)
             values ($1,$2,$3,$4,$5,null,'draft',$6,$7,$8)`,
            [business.id, costingId, line.description || null, line.manualMaterialName || null,
              line.materialItemId, line.unit, line.unitCostSnapshot, line.usedQuantity],
          );
        }
        for (const line of quotation.costLines) {
          await database.query(
            `insert into public.project_costing_cost_lines
              (business_id, costing_id, amount, category, label, notes, paid_to, status)
             values ($1,$2,$3,$4,$5,$6,$7,'draft')`,
            [business.id, costingId, line.amount, line.category, line.label,
              line.notes || null, line.paidTo || null],
          );
        }
      }
    });
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Proyek gagal disimpan.", uncertain: !(error instanceof ProjectCreateValidationError) };
  }

  if (existingProjectId) {
    return { ok: false as const, duplicate: true as const, projectId: existingProjectId, error: "Permintaan ini sudah membuat proyek. Periksa proyek tersebut sebelum mencoba lagi." };
  }

  revalidatePath("/projects");
  revalidatePath(`/projects/${payload.requestId}`);
  return { ok: true as const, projectId: payload.requestId };
}

const updateProjectSchema = z.object({
  deadlineDate: z.string().optional(),
  estimatedCostAmount: z.coerce.number().min(0).optional(),
  estimationMode: z.enum(estimationModes).default("manual"),
  name: z.string().min(2),
  notes: z.string().optional(),
  projectId: z.string().uuid(),
  version: z.string().min(1),
  costingVersion: z.string().refine((value) => value === "" || Number.isFinite(Date.parse(value))),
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
    version: formData.get("version"),
    costingVersion: formData.get("costingVersion")?.toString() ?? "",
    projectType: formData.get("projectType"),
    quotationPayload: formData.get("quotationPayload"),
    quotedAmount: formData.get("quotedAmount"),
    status: formData.get("status"),
  });

  if (!parsedProject.success) return { ok: false as const, error: "Data proyek belum lengkap.", uncertain: false };
  const payload = parsedProject.data;
  const ledger = await createClient();
  const access = await getLedgerAccess();
  if ("redirectTo" in access) redirect(access.redirectTo);
  let conflictProject: { version: string; name: string; status: string; quotedAmount: number; estimatedCostAmount: number } | null = null;
  let conflictCosting: { version: string; notes: string | null; rentMultiplier: number; sellMultiplier: number; targetMarginPercent: number } | null | undefined;

  try {
    await withProfileTransaction(access.profileId, async (database) => {
      const current = await database.query(
        "select id, updated_at::text as updated_at, name, status, quoted_amount, estimated_cost_amount from public.projects where id = $1 and business_id = $2 for update",
        [payload.projectId, business.id],
      );
      if (!current.rows.length) throw new ProjectCreateValidationError("Proyek tidak ditemukan.");
      const currentVersion = current.rows[0].updated_at as string;
      if (currentVersion !== payload.version) {
        conflictProject = { version: currentVersion, name: current.rows[0].name as string,
          status: current.rows[0].status as string, quotedAmount: Number(current.rows[0].quoted_amount),
          estimatedCostAmount: Number(current.rows[0].estimated_cost_amount) };
        return;
      }

      let preparedQuotation: PreparedQuotation | null = null;
      let costingId: string | null = null;
      let quotedAmount = payload.quotedAmount ?? 0;
      let estimatedCostAmount = payload.estimatedCostAmount ?? 0;

      if (payload.estimationMode === "quotation") {
        let parsedQuotation: QuotationPayload;
        try { parsedQuotation = parseQuotationPayload(payload.quotationPayload); }
        catch (error) { throw new ProjectCreateValidationError(error instanceof Error ? error.message : "Quotation tidak valid."); }
        const existingCosting = await database.query(
          `select id, updated_at::text as version,
           coalesce(updated_at = nullif($3, '')::timestamptz, false) as version_matches,
           notes, rent_multiplier, sell_multiplier, target_margin_percent
           from public.project_costings
           where project_id = $1 and business_id = $2 and archived_at is null
           order by created_at desc limit 1 for update`, [payload.projectId, business.id, payload.costingVersion ?? ""],
        );
        if (existingCosting.rows.length) {
          const currentCosting = existingCosting.rows[0];
          if (!currentCosting.version_matches) {
            conflictCosting = {
              version: currentCosting.version as string,
              notes: currentCosting.notes as string | null,
              rentMultiplier: Number(currentCosting.rent_multiplier),
              sellMultiplier: Number(currentCosting.sell_multiplier),
              targetMarginPercent: Number(currentCosting.target_margin_percent),
            };
            return;
          }
          costingId = currentCosting.id as string;
        }
        else {
          if (payload.costingVersion) {
            conflictCosting = null;
            return;
          }
          const ensured = await database.query("select public.ensure_project_costing($1) as id", [payload.projectId]);
          costingId = ensured.rows[0]?.id as string | undefined ?? null;
        }
        if (!costingId) throw new Error("Quotation proyek tidak ditemukan.");
        const [savedMaterialLines, savedCostLines] = await Promise.all([
          database.query("select line_cost from public.project_costing_material_lines where business_id=$1 and costing_id=$2 and status='saved'", [business.id, costingId]),
          database.query("select amount from public.project_costing_cost_lines where business_id=$1 and costing_id=$2 and status='saved'", [business.id, costingId]),
        ]);
        const materialIds = Array.from(new Set(parsedQuotation.materialLines.filter((line) => line.source === "stock").map((line) => line.materialItemId)));
        const balances = materialIds.length
          ? (await database.query(
              `select material_item_id, unit, average_unit_cost from public.material_stock_balances
               where business_id=$1 and material_item_id=any($2::uuid[]) for share`, [business.id, materialIds],
            )).rows as Array<{ average_unit_cost: number; material_item_id: string; unit: MaterialUnit }>
          : [];
        try { preparedQuotation = await prepareQuotation({
          businessId: business.id,
          payload: parsedQuotation,
          savedLines: {
            materialLines: savedMaterialLines.rows as Array<{ lineCost: number }>,
            costLines: savedCostLines.rows as Array<{ amount: number }>,
          },
          ledger,
          stockBalances: balances,
        }); } catch (error) { throw new ProjectCreateValidationError(error instanceof Error ? error.message : "Quotation tidak valid."); }
        quotedAmount = preparedQuotation.quotedAmount;
        estimatedCostAmount = preparedQuotation.estimatedCostAmount;
      }

      const deliveredAt = payload.status === "delivered" ? new Date().toISOString() : null;
      const completedAt = payload.status === "completed" ? new Date().toISOString() : null;
      await database.query(
        `update public.projects set completed_at=$1, deadline_date=$2, delivered_at=$3,
         estimated_cost_amount=$4, name=$5, notes=$6, project_type=$7, quoted_amount=$8, status=$9
         where id=$10 and business_id=$11 and updated_at=$12::timestamptz`,
        [completedAt, payload.deadlineDate || null, deliveredAt, estimatedCostAmount,
          payload.name, payload.notes || null, payload.projectType || null,
          quotedAmount, payload.status, payload.projectId, business.id, payload.version],
      );

      if (preparedQuotation && costingId) {
        const quotation = preparedQuotation;
        await database.query(
          `update public.project_costings set notes=$1, rent_multiplier=$2, sell_multiplier=$3,
           target_margin_percent=$4 where id=$5 and business_id=$6 and archived_at is null`,
          [quotation.payload.notes || null, quotation.payload.rentMultiplier,
            quotation.payload.sellMultiplier, quotation.payload.targetMarginPercent,
            costingId, business.id],
        );
        await database.query(
          "delete from public.project_costing_material_lines where business_id=$1 and costing_id=$2 and status='draft'",
          [business.id, costingId],
        );
        await database.query(
          "delete from public.project_costing_cost_lines where business_id=$1 and costing_id=$2 and status='draft'",
          [business.id, costingId],
        );
        for (const line of quotation.materialLines) {
          await database.query(
            `insert into public.project_costing_material_lines
             (business_id,costing_id,description,manual_material_name,material_item_id,purchase_lot_id,status,unit,unit_cost_snapshot,used_quantity)
             values ($1,$2,$3,$4,$5,null,'draft',$6,$7,$8)`,
            [business.id,costingId,line.description || null,line.manualMaterialName || null,
              line.materialItemId,line.unit,line.unitCostSnapshot,line.usedQuantity],
          );
        }
        for (const line of quotation.costLines) {
          await database.query(
            `insert into public.project_costing_cost_lines
             (business_id,costing_id,amount,category,label,notes,paid_to,status)
             values ($1,$2,$3,$4,$5,$6,$7,'draft')`,
            [business.id,costingId,line.amount,line.category,line.label,line.notes || null,line.paidTo || null],
          );
        }
      }
    });
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Proyek gagal disimpan.", uncertain: !(error instanceof ProjectCreateValidationError) };
  }

  if (conflictProject) return { ok: false as const, conflict: true as const, latestProject: conflictProject, error: "Proyek telah diperbarui di sesi lain. Isian Anda tetap tersimpan." };
  if (conflictCosting !== undefined) return { ok: false as const, conflict: true as const, latestCosting: conflictCosting, error: "Quotation telah diperbarui di sesi lain. Isian Anda tetap tersimpan." };
  revalidatePath("/dashboard");
  revalidatePath("/projects");
  revalidatePath(`/projects/${payload.projectId}`);
  return { ok: true as const, projectId: payload.projectId };
}
