"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  defaultProjectTasks,
  projectTaskStatuses,
  timelineEntryStatuses,
  timelineEntryTypes,
} from "@/domain/atelier-workflow";
import {
  defaultMeasurementFields,
  normalizeMeasurementValues,
} from "@/domain/measurements";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient, getLedgerAccess } from "@/lib/neon/server";
import { withProfileTransaction } from "@/lib/neon/database";

const measurementSchema = z.object({
  requestId: z.string().uuid(),
  clientId: z.string().uuid(),
  measuredAt: z.string().min(1),
  notes: z.string().optional(),
  projectId: z.preprocess(
    (value) => (value === null || value === "" ? undefined : value),
    z.string().uuid().optional(),
  ),
  returnTo: z.string().optional(),
  title: z.string().min(2),
});

const timelineEntrySchema = z.object({
  entryType: z.enum(timelineEntryTypes),
  notes: z.string().optional(),
  projectId: z.string().uuid(),
  returnTo: z.string().optional(),
  scheduledAt: z.string().optional(),
});

const timelineStatusSchema = z.object({
  entryId: z.string().uuid(),
  projectId: z.string().uuid(),
  status: z.enum(timelineEntryStatuses),
});

const taskSeedSchema = z.object({
  projectId: z.string().uuid(),
});

const taskStatusSchema = z.object({
  projectId: z.string().uuid(),
  status: z.enum(projectTaskStatuses),
  taskId: z.string().uuid(),
});

function safeReturnTo(value: string | undefined, fallback: string) {
  if (value?.startsWith("/") && !value.startsWith("//")) {
    return value;
  }

  return fallback;
}

export async function createMeasurementSetAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const parsed = measurementSchema.safeParse({
    requestId: formData.get("requestId"),
    clientId: formData.get("clientId"),
    measuredAt: formData.get("measuredAt"),
    notes: formData.get("notes"),
    projectId: formData.get("projectId"),
    returnTo: formData.get("returnTo")?.toString(),
    title: formData.get("title"),
  });
  if (!parsed.success) return { ok: false as const, error: "Periksa kembali data ukuran.", uncertain: false };
  const payload = parsed.data;
  const measurements = normalizeMeasurementValues(
    Object.fromEntries(defaultMeasurementFields.map((field) => [field.key, formData.get(field.key)])),
  );
  const ledger = await createClient();
  const { data: existing, error: lookupError } = await ledger
    .from("measurement_sets")
    .select("id, client_id")
    .eq("business_id", business.id)
    .eq("id", payload.requestId)
    .maybeSingle<{ id: string; client_id: string }>();
  if (lookupError) return { ok: false as const, error: lookupError.message, uncertain: true };
  if (existing) return { ok: false as const, duplicate: true as const, error: "Ukuran dari permintaan ini mungkin sudah tersimpan. Periksa riwayat klien sebelum mengulang.", clientId: existing.client_id };

  const { error } = await ledger.from("measurement_sets").insert({
    id: payload.requestId,
    business_id: business.id,
    client_id: payload.clientId,
    measured_at: payload.measuredAt,
    measurements,
    notes: payload.notes || null,
    project_id: payload.projectId || null,
    title: payload.title,
  });
  if (error) return { ok: false as const, error: error.message, uncertain: true };

  revalidatePath(`/clients/${payload.clientId}`);
  if (payload.projectId) revalidatePath(`/projects/${payload.projectId}`);
  return { ok: true as const, clientId: payload.clientId };
}

export async function createTimelineEntryAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = timelineEntrySchema.parse({
    entryType: formData.get("entryType"),
    notes: formData.get("notes"),
    projectId: formData.get("projectId"),
    returnTo: formData.get("returnTo")?.toString(),
    scheduledAt: formData.get("scheduledAt"),
  });
  const ledger = await createClient();

  const { error } = await ledger.from("project_timeline_entries").insert({
    business_id: business.id,
    entry_type: payload.entryType,
    notes: payload.notes || null,
    project_id: payload.projectId,
    scheduled_at: payload.scheduledAt || null,
    status: "scheduled",
  });
  const fallback = `/projects/${payload.projectId}`;

  if (error) {
    redirect(
      `${fallback}?atelierError=${encodeURIComponent(error.message)}`,
    );
  }

  revalidatePath("/projects");
  revalidatePath(fallback);
  redirect(safeReturnTo(payload.returnTo, fallback));
}

export async function updateTimelineEntryStatusAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const parsed = timelineStatusSchema.safeParse({
    entryId: formData.get("entryId"),
    projectId: formData.get("projectId"),
    status: formData.get("status"),
  });
  const updatedAt = formData.get("updatedAt")?.toString() ?? "";
  if (!parsed.success || !updatedAt) return { ok: false, error: "Periksa kembali status dan versi agenda." };
  const payload = parsed.data;
  const ledger = await createClient();

  const { data, error } = await ledger
    .from("project_timeline_entries")
    .update({
      completed_at:
        payload.status === "completed" ? new Date().toISOString().slice(0, 10) : null,
      status: payload.status,
    })
    .eq("business_id", business.id)
    .eq("id", payload.entryId)
    .eq("project_id", payload.projectId)
    .eq("updated_at", updatedAt)
    .select("updated_at")
    .maybeSingle<{ updated_at: string }>();
  const fallback = `/projects/${payload.projectId}`;
  if (error) return { ok: false, error: "Agenda belum tersimpan. Periksa koneksi dan coba lagi." };
  if (!data) {
    const current = await ledger.from("project_timeline_entries").select("updated_at, title, status, scheduled_at, scheduled_time, assigned_role, notes")
      .eq("business_id", business.id).eq("project_id", payload.projectId).eq("id", payload.entryId)
      .maybeSingle<{ updated_at: string; title: string | null; status: string; scheduled_at: string | null; scheduled_time: string | null; assigned_role: string | null; notes: string | null }>();
    if (current.error) return { ok: false, error: "Data terbaru belum dapat dimuat. Periksa koneksi dan coba lagi." };
    if (!current.data) return { ok: false, conflict: true, error: "Agenda tidak lagi tersedia." };
    return { ok: false, conflict: true, updatedAt: current.data.updated_at, current: current.data,
      error: "Agenda sudah diubah. Periksa data terbaru sebelum menyimpan." };
  }
  revalidatePath("/calendar");
  revalidatePath("/projects");
  revalidatePath(fallback);
  return { ok: true, updatedAt: data.updated_at };
}

export async function createDefaultProjectTasksAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = taskSeedSchema.parse({ projectId: formData.get("projectId") });
  const access = await getLedgerAccess();
  if ("redirectTo" in access) redirect(access.redirectTo);
  const fallback = `/projects/${payload.projectId}`;

  try {
    await withProfileTransaction(access.profileId, async (database) => {
      await database.query(
        "select pg_advisory_xact_lock(hashtextextended($1, 0))",
        [`${business.id}:${payload.projectId}:default-project-tasks`],
      );
      const project = await database.query(
        "select id from public.projects where id=$1 and business_id=$2",
        [payload.projectId, business.id],
      );
      if (!project.rows.length) throw new Error("Proyek tidak ditemukan.");
      const count = await database.query(
        "select count(*)::int as total from public.project_tasks where project_id=$1 and business_id=$2",
        [payload.projectId, business.id],
      );
      if (Number(count.rows[0].total) > 0) return;
      for (const [index, title] of defaultProjectTasks.entries()) {
        await database.query(
          "insert into public.project_tasks (business_id,project_id,sort_order,title) values ($1,$2,$3,$4)",
          [business.id, payload.projectId, index + 1, title],
        );
      }
    });
  } catch (error) {
    redirect(`${fallback}?atelierError=${encodeURIComponent(error instanceof Error ? error.message : "Checklist gagal dibuat.")}`);
  }

  revalidatePath("/projects");
  revalidatePath(fallback);
  redirect(fallback);
}

export async function updateProjectTaskStatusAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = taskStatusSchema.parse({
    projectId: formData.get("projectId"),
    status: formData.get("status"),
    taskId: formData.get("taskId"),
  });
  const updatedAt = formData.get("updatedAt")?.toString() ?? "";
  if (!updatedAt) redirect(`/projects/${payload.projectId}?atelierError=${encodeURIComponent("Versi pekerjaan tidak tersedia. Muat ulang halaman.")}`);
  const ledger = await createClient();

  const { data, error } = await ledger
    .from("project_tasks")
    .update({
      completed_at:
        payload.status === "done" ? new Date().toISOString().slice(0, 10) : null,
      status: payload.status,
    })
    .eq("business_id", business.id)
    .eq("id", payload.taskId)
    .eq("project_id", payload.projectId)
    .eq("updated_at", updatedAt)
    .select("updated_at")
    .maybeSingle<{ updated_at: string }>();
  const fallback = `/projects/${payload.projectId}`;

  if (error) {
    redirect(
      `${fallback}?atelierError=${encodeURIComponent(error.message)}`,
    );
  }
  if (!data) redirect(`${fallback}?atelierError=${encodeURIComponent("Pekerjaan sudah diubah. Muat data terbaru sebelum menyimpan.")}`);

  revalidatePath("/projects");
  revalidatePath(fallback);
  redirect(fallback);
}
