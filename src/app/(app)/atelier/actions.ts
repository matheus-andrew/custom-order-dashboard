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
import { createClient } from "@/lib/neon/server";

const measurementSchema = z.object({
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
  const payload = measurementSchema.parse({
    clientId: formData.get("clientId"),
    measuredAt: formData.get("measuredAt"),
    notes: formData.get("notes"),
    projectId: formData.get("projectId"),
    returnTo: formData.get("returnTo")?.toString(),
    title: formData.get("title"),
  });
  const measurements = normalizeMeasurementValues(
    Object.fromEntries(
      defaultMeasurementFields.map((field) => [
        field.key,
        formData.get(field.key),
      ]),
    ),
  );
  const ledger = await createClient();

  const { error } = await ledger.from("measurement_sets").insert({
    business_id: business.id,
    client_id: payload.clientId,
    measured_at: payload.measuredAt,
    measurements,
    notes: payload.notes || null,
    project_id: payload.projectId || null,
    title: payload.title,
  });
  const fallback = payload.projectId
    ? `/projects/${payload.projectId}`
    : `/clients/${payload.clientId}`;

  if (error) {
    redirect(
      `${fallback}?atelierError=${encodeURIComponent(error.message)}`,
    );
  }

  revalidatePath(`/clients/${payload.clientId}`);
  if (payload.projectId) {
    revalidatePath(`/projects/${payload.projectId}`);
  }
  redirect(safeReturnTo(payload.returnTo, fallback));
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
  const payload = timelineStatusSchema.parse({
    entryId: formData.get("entryId"),
    projectId: formData.get("projectId"),
    status: formData.get("status"),
  });
  const ledger = await createClient();

  const { error } = await ledger
    .from("project_timeline_entries")
    .update({
      completed_at:
        payload.status === "completed" ? new Date().toISOString().slice(0, 10) : null,
      status: payload.status,
    })
    .eq("business_id", business.id)
    .eq("id", payload.entryId)
    .eq("project_id", payload.projectId);
  const fallback = `/projects/${payload.projectId}`;

  if (error) {
    redirect(
      `${fallback}?atelierError=${encodeURIComponent(error.message)}`,
    );
  }

  revalidatePath("/projects");
  revalidatePath(fallback);
  redirect(fallback);
}

export async function createDefaultProjectTasksAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = taskSeedSchema.parse({
    projectId: formData.get("projectId"),
  });
  const ledger = await createClient();

  const { count, error: countError } = await ledger
    .from("project_tasks")
    .select("id", { count: "exact", head: true })
    .eq("business_id", business.id)
    .eq("project_id", payload.projectId);
  const fallback = `/projects/${payload.projectId}`;

  if (countError) {
    redirect(
      `${fallback}?atelierError=${encodeURIComponent(countError.message)}`,
    );
  }

  if ((count ?? 0) === 0) {
    const { error } = await ledger.from("project_tasks").insert(
      defaultProjectTasks.map((title, index) => ({
        business_id: business.id,
        project_id: payload.projectId,
        sort_order: index + 1,
        title,
      })),
    );

    if (error) {
      redirect(
        `${fallback}?atelierError=${encodeURIComponent(error.message)}`,
      );
    }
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
  const ledger = await createClient();

  const { error } = await ledger
    .from("project_tasks")
    .update({
      completed_at:
        payload.status === "done" ? new Date().toISOString().slice(0, 10) : null,
      status: payload.status,
    })
    .eq("business_id", business.id)
    .eq("id", payload.taskId)
    .eq("project_id", payload.projectId);
  const fallback = `/projects/${payload.projectId}`;

  if (error) {
    redirect(
      `${fallback}?atelierError=${encodeURIComponent(error.message)}`,
    );
  }

  revalidatePath("/projects");
  revalidatePath(fallback);
  redirect(fallback);
}
