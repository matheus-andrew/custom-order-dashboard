"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  atelierDecisionStatuses,
  atelierTaskStatuses,
  mapAtelierTaskStatus,
  materialNeedStatuses,
  projectQualityStatuses,
  toCalendarDateKey,
} from "@/domain/atelier-production";
import { timelineEntryTypes } from "@/domain/atelier-workflow";
import type { CalendarSaveResult, CalendarScheduleKind } from "@/domain/calendar";
import { getCurrentBusinessAccess, requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";

const taskSchema = z.object({
  assignedRole: z.string().trim().optional(),
  category: z.string().trim().optional(),
  dueDate: z.string().date(),
  notes: z.string().optional(),
  projectId: z.string().uuid(),
  startDate: z.string().date().optional(),
  status: z.enum(atelierTaskStatuses).default("Planning"),
  subline: z.string().trim().optional(),
  title: z.string().trim().min(2),
  workDates: z.string().optional(),
});

const updateTaskSchema = z.object({
  projectId: z.string().uuid(),
  status: z.enum(atelierTaskStatuses),
  taskId: z.string().uuid(),
});

const taskDetailsSchema = z.object({
  assignedRole: z.string().trim().optional(),
  category: z.string().trim().optional(),
  dueDate: z.preprocess((value) => value === "" ? undefined : value, z.string().date().optional()),
  notes: z.string().optional(),
  projectId: z.string().uuid(),
  startDate: z.preprocess((value) => value === "" ? undefined : value, z.string().date().optional()),
  status: z.enum(atelierTaskStatuses),
  subline: z.string().trim().optional(),
  taskId: z.string().uuid(),
  title: z.string().trim().min(2),
  workDates: z.string().optional(),
});

const agendaSchema = z.object({
  assignedRole: z.string().trim().optional(),
  entryType: z.enum(timelineEntryTypes),
  isTentative: z.coerce.boolean().default(false),
  notes: z.string().optional(),
  projectId: z.string().uuid(),
  scheduledAt: z.string().date(),
  scheduledTime: z.string().optional(),
  title: z.string().trim().min(2),
});

const decisionSchema = z.object({
  assignedTo: z.string().trim().optional(),
  notes: z.string().optional(),
  projectId: z.string().uuid(),
  reviewerRegion: z.string().trim().optional(),
  status: z.enum(atelierDecisionStatuses).default("needs_checking"),
  targetDate: z.string().date().optional(),
  title: z.string().trim().min(2),
});

const decisionStatusSchema = z.object({
  decisionId: z.string().uuid(),
  projectId: z.string().uuid(),
  status: z.enum(atelierDecisionStatuses),
});

const materialNeedSchema = z.object({
  name: z.string().trim().min(2),
  notes: z.string().optional(),
  projectId: z.string().uuid(),
  quantity: z.preprocess((value) => value === "" ? undefined : value, z.coerce.number().positive().optional()),
  status: z.enum(materialNeedStatuses).default("planned"),
  targetDate: z.string().date().optional(),
  unit: z.string().trim().optional(),
});

const materialNeedStatusSchema = z.object({
  needId: z.string().uuid(),
  projectId: z.string().uuid(),
  status: z.enum(materialNeedStatuses),
});

const monthNoteSchema = z.object({
  focus: z.string().optional(),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  notes: z.string().optional(),
});

const calendarReturnContextSchema = z.object({
  calendarMonth: z.preprocess((value) => value === "" ? undefined : value, z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional()),
  selectedDate: z.preprocess((value) => value === "" ? undefined : value, z.string().date().optional()),
}).refine(({ calendarMonth, selectedDate }) =>
  !calendarMonth || !selectedDate || selectedDate.startsWith(`${calendarMonth}-`),
);

const qualityCheckSchema = z.object({
  notes: z.string().optional(),
  projectId: z.string().uuid(),
  title: z.string().trim().min(2),
});
const qualityCheckStatusSchema = z.object({
  projectId: z.string().uuid(),
  qualityCheckId: z.string().uuid(),
  status: z.enum(projectQualityStatuses),
});

const projectStatusSchema = z.object({
  projectId: z.string().uuid(),
  status: z.enum(["Planning", "Sampling", "In Progress", "Hand Over", "Need Checking", "Waiting for Client", "Delayed", "Done"]),
});
const projectDetailsSchema = z.object({
  group: z.string().trim().optional(),
  name: z.string().trim().min(2),
  notes: z.string().optional(),
  owner: z.string().trim().optional(),
  projectId: z.string().uuid(),
  stage: z.string().trim().optional(),
  type: z.string().trim().optional(),
  workflow: z.string().trim().optional(),
});

function read(formData: FormData, key: string) {
  return formData.get(key)?.toString() ?? "";
}

function redirectBack(path: string, error?: string): never {
  redirect(error ? `${path}?error=${encodeURIComponent(error)}` : path);
}

function calendarReturnPath(formData: FormData, error?: string) {
  const context = calendarReturnContextSchema.parse({
    calendarMonth: read(formData, "calendarMonth"),
    selectedDate: read(formData, "selectedDate"),
  });
  const params = new URLSearchParams();
  if (context.calendarMonth) params.set("month", context.calendarMonth);
  if (context.selectedDate) params.set("selected", context.selectedDate);
  if (error) params.set("error", error);
  const query = params.toString();
  return query ? `/calendar?${query}` : "/calendar";
}

function parseWorkDates(value: string | undefined, fallback?: string) {
  const dates = (value ?? "")
    .split(",")
    .map((date) => date.trim())
    .filter(Boolean);
  const parsed = z.array(z.string().date()).safeParse(dates);
  return parsed.success && parsed.data.length ? parsed.data : fallback ? [fallback] : [];
}

type SavedScheduleRow = {
  id: string;
  project_id: string;
  title: string;
  assigned_role: string | null;
  is_tentative: boolean;
  scheduled_dates?: (string | Date)[];
  due_date?: string | Date;
  scheduled_at?: string | Date;
  scheduled_time?: string | null;
};

type ScheduleAccess = { business: { id: string }; ledger: Awaited<ReturnType<typeof createClient>> };

async function persistCalendarTask(formData: FormData, id: string, { business, ledger }: ScheduleAccess): Promise<CalendarSaveResult> {
  const payload = taskSchema.parse({
    assignedRole: read(formData, "assignedRole"),
    category: read(formData, "category"),
    dueDate: read(formData, "dueDate"),
    notes: read(formData, "notes"),
    projectId: read(formData, "projectId"),
    startDate: read(formData, "startDate") || undefined,
    status: read(formData, "status") || "Planning",
    subline: read(formData, "subline"),
    title: read(formData, "title"),
    workDates: read(formData, "workDates"),
  });
  const [{ data: project }, { count, error: countError }] = await Promise.all([
    ledger.from("projects").select("atelier_status").eq("business_id", business.id).eq("id", payload.projectId).maybeSingle<{ atelier_status: string | null }>(),
    ledger.from("project_tasks").select("id", { count: "exact", head: true }).eq("business_id", business.id).eq("project_id", payload.projectId),
  ]);
  if (!project || countError) return { error: countError ? "Pekerjaan gagal disimpan." : "Proyek tidak ditemukan." };
  const status = mapAtelierTaskStatus(payload.status);
  const columns = "id, project_id, title, assigned_role, is_tentative, scheduled_dates, due_date";
  const inserted = await ledger.from("project_tasks").insert({
    id,
    assigned_role: payload.assignedRole || null,
    atelier_status: payload.status,
    business_id: business.id,
    due_date: payload.dueDate,
    is_tentative: false,
    notes: payload.notes || null,
    project_id: payload.projectId,
    scheduled_dates: parseWorkDates(payload.workDates, payload.dueDate),
    sort_order: (count ?? 0) + 1,
    start_date: payload.startDate || payload.dueDate,
    status,
    title: payload.title,
    work_category: payload.category || null,
    work_subline: payload.subline || null,
  }).select(columns).single<SavedScheduleRow>();
  const saved = inserted.data ?? (await ledger.from("project_tasks").select(columns)
    .eq("business_id", business.id).eq("project_id", payload.projectId).eq("id", id).maybeSingle<SavedScheduleRow>()).data;
  if (!saved) return { error: "Pekerjaan gagal disimpan. Silakan coba lagi." };
  revalidatePath("/projects");
  revalidatePath(`/projects/${payload.projectId}`);
  const dates = saved.scheduled_dates?.length ? saved.scheduled_dates : saved.due_date ? [saved.due_date] : [];
  return { events: [...new Set(dates.map(toCalendarDateKey))].map((date) => ({
    date,
    id: `${saved.id}:${date}`,
    projectId: saved.project_id,
    role: saved.assigned_role,
    status: project.atelier_status ?? "Planning",
    tentative: saved.is_tentative,
    time: null,
    title: saved.title,
  })) };
}

export async function createCalendarTaskAction(formData: FormData) {
  const returnPath = calendarReturnPath(formData);
  const business = await requireCurrentBusiness();
  const result = await persistCalendarTask(formData, crypto.randomUUID(), { business, ledger: await createClient() });
  if (!result.error) revalidatePath("/calendar");
  redirectBack(result.error ? calendarReturnPath(formData, result.error) : returnPath);
}

export async function updateCalendarTaskStatusAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = updateTaskSchema.parse({
    projectId: read(formData, "projectId"),
    status: read(formData, "status"),
    taskId: read(formData, "taskId"),
  });
  const ledger = await createClient();
  const { error } = await ledger.from("project_tasks").update({
    atelier_status: payload.status,
    completed_at: mapAtelierTaskStatus(payload.status) === "done" ? new Date().toISOString().slice(0, 10) : null,
    status: mapAtelierTaskStatus(payload.status),
  }).eq("business_id", business.id).eq("id", payload.taskId).eq("project_id", payload.projectId);
  if (error) redirectBack(`/projects/${payload.projectId}`, error.message);
  revalidatePath("/calendar");
  revalidatePath("/projects");
  revalidatePath(`/projects/${payload.projectId}`);
  redirectBack(`/projects/${payload.projectId}`);
}

export async function updateCalendarTaskDetailsAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = taskDetailsSchema.parse({
    assignedRole: read(formData, "assignedRole"),
    category: read(formData, "category"),
    dueDate: read(formData, "dueDate"),
    notes: read(formData, "notes"),
    projectId: read(formData, "projectId"),
    startDate: read(formData, "startDate"),
    status: read(formData, "status"),
    subline: read(formData, "subline"),
    taskId: read(formData, "taskId"),
    title: read(formData, "title"),
    workDates: read(formData, "workDates"),
  });
  const ledger = await createClient();
  const status = mapAtelierTaskStatus(payload.status);
  const { error } = await ledger.from("project_tasks").update({
    assigned_role: payload.assignedRole || null,
    atelier_status: payload.status,
    completed_at: status === "done" ? new Date().toISOString().slice(0, 10) : null,
    due_date: payload.dueDate || null,
    notes: payload.notes || null,
    scheduled_dates: parseWorkDates(payload.workDates, payload.dueDate),
    start_date: payload.startDate || null,
    status,
    title: payload.title,
    work_category: payload.category || null,
    work_subline: payload.subline || null,
  }).eq("business_id", business.id).eq("project_id", payload.projectId).eq("id", payload.taskId);
  if (error) redirectBack(`/projects/${payload.projectId}`, error.message);
  revalidatePath("/calendar");
  revalidatePath("/projects");
  revalidatePath(`/projects/${payload.projectId}`);
  redirectBack(`/projects/${payload.projectId}`);
}

export async function updateAtelierProjectStatusAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = projectStatusSchema.parse({
    projectId: read(formData, "projectId"),
    status: read(formData, "status"),
  });
  const ledger = await createClient();
  const { error } = await ledger.from("projects").update({ atelier_status: payload.status })
    .eq("business_id", business.id).eq("id", payload.projectId).eq("financial_tracking_enabled", false);
  if (error) redirectBack(`/projects/${payload.projectId}`, error.message);
  revalidatePath("/calendar");
  revalidatePath("/projects");
  revalidatePath(`/projects/${payload.projectId}`);
  redirectBack(`/projects/${payload.projectId}`);
}

export async function updateAtelierProjectDetailsAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = projectDetailsSchema.parse({
    group: read(formData, "group"),
    name: read(formData, "name"),
    notes: read(formData, "notes"),
    owner: read(formData, "owner"),
    projectId: read(formData, "projectId"),
    stage: read(formData, "stage"),
    type: read(formData, "type"),
    workflow: read(formData, "workflow"),
  });
  const ledger = await createClient();
  const { error } = await ledger.from("projects").update({
    atelier_group: payload.group || null,
    atelier_owner: payload.owner || null,
    atelier_stage: payload.stage || null,
    atelier_type: payload.type || null,
    atelier_workflow: payload.workflow || null,
    name: payload.name,
    notes: payload.notes || null,
    project_type: payload.type || null,
  }).eq("business_id", business.id).eq("id", payload.projectId).eq("financial_tracking_enabled", false);
  if (error) redirectBack(`/projects/${payload.projectId}`, error.message);
  revalidatePath("/calendar");
  revalidatePath("/projects");
  revalidatePath(`/projects/${payload.projectId}`);
  redirectBack(`/projects/${payload.projectId}`);
}

async function persistCalendarAgenda(formData: FormData, id: string, { business, ledger }: ScheduleAccess): Promise<CalendarSaveResult> {
  const payload = agendaSchema.parse({
    assignedRole: read(formData, "assignedRole"),
    entryType: read(formData, "entryType"),
    isTentative: read(formData, "isTentative") === "on",
    notes: read(formData, "notes"),
    projectId: read(formData, "projectId"),
    scheduledAt: read(formData, "scheduledAt"),
    scheduledTime: read(formData, "scheduledTime"),
    title: read(formData, "title"),
  });
  const { data: project } = await ledger.from("projects").select("atelier_status").eq("business_id", business.id).eq("id", payload.projectId).maybeSingle<{ atelier_status: string | null }>();
  if (!project) return { error: "Proyek tidak ditemukan." };
  const columns = "id, project_id, title, assigned_role, is_tentative, scheduled_at, scheduled_time";
  const inserted = await ledger.from("project_timeline_entries").insert({
    id,
    assigned_role: payload.assignedRole || null,
    business_id: business.id,
    entry_type: payload.entryType,
    is_tentative: payload.isTentative,
    notes: payload.notes || null,
    project_id: payload.projectId,
    scheduled_at: payload.scheduledAt,
    scheduled_time: payload.scheduledTime || null,
    status: "scheduled",
    title: payload.title,
    timezone: "Asia/Jakarta",
  }).select(columns).single<SavedScheduleRow>();
  const saved = inserted.data ?? (await ledger.from("project_timeline_entries").select(columns)
    .eq("business_id", business.id).eq("project_id", payload.projectId).eq("id", id).maybeSingle<SavedScheduleRow>()).data;
  if (!saved?.scheduled_at) return { error: "Agenda gagal disimpan. Silakan coba lagi." };
  revalidatePath("/projects");
  revalidatePath(`/projects/${payload.projectId}`);
  return { events: [{
    date: toCalendarDateKey(saved.scheduled_at),
    id: saved.id,
    projectId: saved.project_id,
    role: saved.assigned_role,
    status: project.atelier_status ?? "Planning",
    tentative: saved.is_tentative,
    time: saved.scheduled_time ?? null,
    title: saved.title,
  }] };
}

export async function createCalendarAgendaAction(formData: FormData) {
  const returnPath = calendarReturnPath(formData);
  const business = await requireCurrentBusiness();
  const result = await persistCalendarAgenda(formData, crypto.randomUUID(), { business, ledger: await createClient() });
  if (!result.error) revalidatePath("/calendar");
  redirectBack(result.error ? calendarReturnPath(formData, result.error) : returnPath);
}

export async function saveCalendarSchedule(kind: CalendarScheduleKind, id: string, formData: FormData): Promise<CalendarSaveResult> {
  if ((kind !== "task" && kind !== "agenda") || !z.uuid().safeParse(id).success) {
    return { error: "Permintaan jadwal tidak valid." };
  }
  try {
    const access = await getCurrentBusinessAccess();
    if ("redirectTo" in access) return { error: "Sesi atau akses bisnis tidak tersedia.", status: access.status };
    return await (kind === "task" ? persistCalendarTask(formData, id, access) : persistCalendarAgenda(formData, id, access));
  } catch (error) {
    if (error instanceof z.ZodError) return { error: "Periksa kembali judul, proyek, dan tanggal jadwal." };
    throw error;
  }
}

export async function createDecisionAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = decisionSchema.parse({
    assignedTo: read(formData, "assignedTo"),
    notes: read(formData, "notes"),
    projectId: read(formData, "projectId"),
    reviewerRegion: read(formData, "reviewerRegion"),
    status: read(formData, "status") || "needs_checking",
    targetDate: read(formData, "targetDate") || undefined,
    title: read(formData, "title"),
  });
  const ledger = await createClient();
  const { data: project } = await ledger.from("projects").select("id").eq("business_id", business.id).eq("id", payload.projectId).maybeSingle();
  if (!project) redirectBack("/decisions", "Proyek tidak ditemukan.");
  const { error } = await ledger.from("project_decisions").insert({
    assigned_to: payload.assignedTo || null,
    business_id: business.id,
    notes: payload.notes || null,
    project_id: payload.projectId,
    reviewer_region: payload.reviewerRegion || null,
    status: payload.status,
    target_date: payload.targetDate || null,
    title: payload.title,
  });
  if (error) redirectBack("/decisions", error.message);
  revalidatePath("/decisions");
  revalidatePath(`/projects/${payload.projectId}`);
  redirectBack("/decisions");
}

export async function updateDecisionStatusAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = decisionStatusSchema.parse({
    decisionId: read(formData, "decisionId"),
    projectId: read(formData, "projectId"),
    status: read(formData, "status"),
  });
  const ledger = await createClient();
  const { error } = await ledger.from("project_decisions").update({ status: payload.status })
    .eq("business_id", business.id).eq("project_id", payload.projectId).eq("id", payload.decisionId);
  if (error) redirectBack("/decisions", error.message);
  revalidatePath("/decisions");
  revalidatePath(`/projects/${payload.projectId}`);
  redirectBack("/decisions");
}

export async function createMaterialNeedAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = materialNeedSchema.parse({
    name: read(formData, "name"),
    notes: read(formData, "notes"),
    projectId: read(formData, "projectId"),
    quantity: read(formData, "quantity"),
    status: read(formData, "status") || "planned",
    targetDate: read(formData, "targetDate") || undefined,
    unit: read(formData, "unit"),
  });
  const ledger = await createClient();
  const { data: project } = await ledger.from("projects").select("id").eq("business_id", business.id).eq("id", payload.projectId).maybeSingle();
  if (!project) redirectBack("/materials", "Proyek tidak ditemukan.");
  const { error } = await ledger.from("project_material_needs").insert({
    business_id: business.id,
    name: payload.name,
    notes: payload.notes || null,
    project_id: payload.projectId,
    quantity: payload.quantity ?? null,
    status: payload.status,
    target_date: payload.targetDate || null,
    unit: payload.unit || null,
  });
  if (error) redirectBack("/materials", error.message);
  revalidatePath("/materials");
  revalidatePath(`/projects/${payload.projectId}`);
  redirectBack("/materials");
}

export async function updateMaterialNeedStatusAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = materialNeedStatusSchema.parse({
    needId: read(formData, "needId"),
    projectId: read(formData, "projectId"),
    status: read(formData, "status"),
  });
  const ledger = await createClient();
  const { error } = await ledger.from("project_material_needs").update({ status: payload.status })
    .eq("business_id", business.id).eq("project_id", payload.projectId).eq("id", payload.needId);
  if (error) redirectBack("/materials", error.message);
  revalidatePath("/materials");
  revalidatePath(`/projects/${payload.projectId}`);
  redirectBack("/materials");
}

export async function createProjectQualityCheckAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = qualityCheckSchema.parse({
    notes: read(formData, "notes"),
    projectId: read(formData, "projectId"),
    title: read(formData, "title"),
  });
  const ledger = await createClient();
  const { data: existing, error: countError } = await ledger.from("project_quality_checks")
    .select("id").eq("business_id", business.id).eq("project_id", payload.projectId).order("sort_order", { ascending: false }).limit(1).returns<Array<{ id: string }>>();
  if (countError) redirectBack(`/projects/${payload.projectId}`, countError.message);
  const { error } = await ledger.from("project_quality_checks").insert({
    business_id: business.id,
    notes: payload.notes || null,
    project_id: payload.projectId,
    sort_order: (existing?.length ?? 0) + 1,
    title: payload.title,
  });
  if (error) redirectBack(`/projects/${payload.projectId}`, error.message);
  revalidatePath(`/projects/${payload.projectId}`);
  redirectBack(`/projects/${payload.projectId}`);
}

export async function updateProjectQualityCheckAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = qualityCheckStatusSchema.parse({
    projectId: read(formData, "projectId"),
    qualityCheckId: read(formData, "qualityCheckId"),
    status: read(formData, "status"),
  });
  const ledger = await createClient();
  const { error } = await ledger.from("project_quality_checks").update({ status: payload.status })
    .eq("business_id", business.id).eq("project_id", payload.projectId).eq("id", payload.qualityCheckId);
  if (error) redirectBack(`/projects/${payload.projectId}`, error.message);
  revalidatePath(`/projects/${payload.projectId}`);
  redirectBack(`/projects/${payload.projectId}`);
}

export async function saveMonthlyPlanningNotes(formData: FormData) {
  const access = await getCurrentBusinessAccess();
  if ("redirectTo" in access) return { error: "Sesi atau akses bisnis tidak tersedia.", status: access.status };
  const { business, ledger } = access;
  const parsed = monthNoteSchema.safeParse({
    focus: read(formData, "focus"),
    month: read(formData, "month"),
    notes: read(formData, "notes"),
  });
  if (!parsed.success) return { error: "Catatan atau bulan tidak valid.", status: 422 };
  const payload = parsed.data;
  const month = `${payload.month}-01`;
  const notes = { focus: payload.focus || "", notes: payload.notes || "" };
  const { data: current, error: selectError } = await ledger.from("monthly_planning_notes")
    .select("id").eq("business_id", business.id).eq("month", month).maybeSingle();
  if (selectError) return { error: "Catatan gagal disimpan. Silakan coba lagi.", status: 500 };
  const result = current
    ? await ledger.from("monthly_planning_notes").update(notes)
      .eq("business_id", business.id).eq("id", current.id)
    : await ledger.from("monthly_planning_notes").insert({
      business_id: business.id, month, ...notes,
    });
  if (result.error) return { error: "Catatan gagal disimpan. Silakan coba lagi.", status: 500 };
  revalidatePath("/calendar");
  return { notes };
}

