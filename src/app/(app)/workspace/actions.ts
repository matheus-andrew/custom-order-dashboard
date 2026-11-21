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
  type ProjectQualityCheckSnapshot,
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
  workDates: z.string().optional().refine((value) => !value || value.split(",").map((date) => date.trim()).filter(Boolean).every((date) => z.string().date().safeParse(date).success)),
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
  entry_type?: string;
  notes?: string | null;
  updated_at?: string;
  atelier_status?: string | null;
  work_category?: string | null;
  work_subline?: string | null;
  start_date?: string | Date | null;
  status?: string;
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
  const columns = "id, project_id, title, assigned_role, is_tentative, scheduled_dates, due_date, start_date, notes, atelier_status, work_category, work_subline, status";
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
  if (!inserted.data && (
    saved.title !== payload.title || saved.assigned_role !== (payload.assignedRole || null) ||
    saved.atelier_status !== payload.status || saved.status !== status || saved.is_tentative !== false ||
    saved.work_category !== (payload.category || null) || saved.work_subline !== (payload.subline || null) ||
    saved.notes !== (payload.notes || null) || !saved.due_date || toCalendarDateKey(saved.due_date) !== payload.dueDate ||
    !saved.start_date || toCalendarDateKey(saved.start_date) !== (payload.startDate || payload.dueDate) ||
    JSON.stringify((saved.scheduled_dates ?? []).map(toCalendarDateKey)) !== JSON.stringify(parseWorkDates(payload.workDates, payload.dueDate))
  )) return { error: "Permintaan sebelumnya sudah tersimpan dengan isian berbeda. Periksa jadwal sebelum membuat perubahan baru." };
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
  const updatedAt = read(formData, "updatedAt");
  if (!updatedAt) redirectBack(`/projects/${payload.projectId}`, "Versi pekerjaan tidak tersedia. Muat ulang halaman.");
  const ledger = await createClient();
  const { data, error } = await ledger.from("project_tasks").update({
    atelier_status: payload.status,
    completed_at: mapAtelierTaskStatus(payload.status) === "done" ? new Date().toISOString().slice(0, 10) : null,
    status: mapAtelierTaskStatus(payload.status),
  }).eq("business_id", business.id).eq("id", payload.taskId).eq("project_id", payload.projectId)
    .eq("updated_at", updatedAt).select("updated_at").maybeSingle<{ updated_at: string }>();
  if (error) redirectBack(`/projects/${payload.projectId}`, error.message);
  if (!data) redirectBack(`/projects/${payload.projectId}`, "Pekerjaan sudah diubah. Muat data terbaru sebelum menyimpan.");
  revalidatePath("/calendar");
  revalidatePath("/projects");
  revalidatePath(`/projects/${payload.projectId}`);
  redirectBack(`/projects/${payload.projectId}`);
}

export async function updateCalendarTaskDetailsAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const parsed = taskDetailsSchema.safeParse({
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
  const updatedAt = read(formData, "updatedAt");
  if (!parsed.success || !updatedAt) return { ok: false, error: "Periksa kembali pekerjaan, status, tanggal, dan versi data." };
  const payload = parsed.data;
  const ledger = await createClient();
  const status = mapAtelierTaskStatus(payload.status);
  const { data, error } = await ledger.from("project_tasks").update({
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
  }).eq("business_id", business.id).eq("project_id", payload.projectId).eq("id", payload.taskId)
    .eq("updated_at", updatedAt).select("updated_at").maybeSingle<{ updated_at: string }>();
  if (error) return { ok: false, error: "Pekerjaan belum tersimpan. Periksa koneksi dan coba lagi." };
  if (!data) {
    const current = await ledger.from("project_tasks")
      .select("updated_at, title, atelier_status, work_category, work_subline, assigned_role, start_date, due_date, scheduled_dates, notes")
      .eq("business_id", business.id).eq("project_id", payload.projectId).eq("id", payload.taskId)
      .maybeSingle<{ updated_at: string; title: string; atelier_status: string | null; work_category: string | null; work_subline: string | null; assigned_role: string | null; start_date: string | null; due_date: string | null; scheduled_dates: Array<string | Date> | null; notes: string | null }>();
    if (current.error) return { ok: false, error: "Data terbaru belum dapat dimuat. Periksa koneksi dan coba lagi." };
    if (!current.data) return { ok: false, conflict: true, error: "Pekerjaan tidak lagi tersedia." };
    return { ok: false, conflict: true, updatedAt: current.data.updated_at,
      current: { ...current.data, scheduled_dates: (current.data.scheduled_dates ?? []).map(toCalendarDateKey) },
      error: "Pekerjaan sudah diubah. Periksa data terbaru sebelum menyimpan." };
  }
  revalidatePath("/calendar");
  revalidatePath("/projects");
  revalidatePath(`/projects/${payload.projectId}`);
  return { ok: true, updatedAt: data.updated_at };
}

export async function updateAtelierProjectStatusAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = projectStatusSchema.parse({
    projectId: read(formData, "projectId"),
    status: read(formData, "status"),
  });
  const ledger = await createClient();
  const updatedAt = read(formData, "updatedAt");
  if (!updatedAt) return { ok: false, error: "Versi proyek tidak tersedia. Muat ulang halaman." };
  const { data, error } = await ledger.from("projects").update({ atelier_status: payload.status })
    .eq("business_id", business.id).eq("id", payload.projectId).eq("financial_tracking_enabled", false)
    .eq("updated_at", updatedAt).select("updated_at").maybeSingle<{ updated_at: string }>();
  if (error) return { ok: false, error: "Status belum tersimpan. Periksa koneksi dan coba lagi." };
  if (!data) return currentProjectConflict(ledger, business.id, payload.projectId);
  revalidatePath("/calendar");
  revalidatePath("/projects");
  revalidatePath(`/projects/${payload.projectId}`);
  return { ok: true, updatedAt: data.updated_at };
}

async function currentProjectConflict(ledger: Awaited<ReturnType<typeof createClient>>, businessId: string, projectId: string) {
  const { data, error } = await ledger.from("projects").select("updated_at, name, atelier_status, atelier_type, atelier_group, atelier_stage, atelier_owner, atelier_workflow, notes")
    .eq("business_id", businessId).eq("id", projectId).eq("financial_tracking_enabled", false)
    .maybeSingle<{ updated_at: string; name: string; atelier_status: string | null; atelier_type: string | null; atelier_group: string | null; atelier_stage: string | null; atelier_owner: string | null; atelier_workflow: string | null; notes: string | null }>();
  if (error) return { ok: false, error: "Data terbaru belum dapat dimuat. Periksa koneksi dan coba lagi." };
  if (!data) return { ok: false, conflict: true, error: "Proyek tidak lagi tersedia." };
  return { ok: false, conflict: true, updatedAt: data.updated_at, current: data, error: "Proyek sudah diubah. Periksa data terbaru sebelum menyimpan." };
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
  const updatedAt = read(formData, "updatedAt");
  if (!updatedAt) return { ok: false, error: "Versi proyek tidak tersedia. Muat ulang halaman." };
  const { data, error } = await ledger.from("projects").update({
    atelier_group: payload.group || null,
    atelier_owner: payload.owner || null,
    atelier_stage: payload.stage || null,
    atelier_type: payload.type || null,
    atelier_workflow: payload.workflow || null,
    name: payload.name,
    notes: payload.notes || null,
    project_type: payload.type || null,
  }).eq("business_id", business.id).eq("id", payload.projectId).eq("financial_tracking_enabled", false)
    .eq("updated_at", updatedAt).select("updated_at").maybeSingle<{ updated_at: string }>();
  if (error) return { ok: false, error: "Detail belum tersimpan. Periksa koneksi dan coba lagi." };
  if (!data) return currentProjectConflict(ledger, business.id, payload.projectId);
  revalidatePath("/calendar");
  revalidatePath("/projects");
  revalidatePath(`/projects/${payload.projectId}`);
  return { ok: true, updatedAt: data.updated_at };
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
  const columns = "id, project_id, title, assigned_role, is_tentative, scheduled_at, scheduled_time, entry_type, notes, status, updated_at";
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
  if (!saved?.scheduled_at || !saved.updated_at) return { error: "Agenda gagal disimpan. Silakan coba lagi." };
  if (!inserted.data && (
    saved.title !== payload.title || saved.assigned_role !== (payload.assignedRole || null) ||
    saved.is_tentative !== payload.isTentative || saved.entry_type !== payload.entryType || saved.status !== "scheduled" ||
    saved.notes !== (payload.notes || null) || toCalendarDateKey(saved.scheduled_at) !== payload.scheduledAt ||
    (saved.scheduled_time?.slice(0, 5) || null) !== (payload.scheduledTime?.slice(0, 5) || null)
  )) return { error: "Permintaan sebelumnya sudah tersimpan dengan isian berbeda. Periksa agenda sebelum membuat perubahan baru." };
  revalidatePath("/projects");
  revalidatePath(`/projects/${payload.projectId}`);
  return { events: [{
    date: toCalendarDateKey(saved.scheduled_at),
    agendaStatus: "scheduled",
    entryType: payload.entryType,
    id: saved.id,
    notes: saved.notes ?? null,
    projectId: saved.project_id,
    role: saved.assigned_role,
    status: project.atelier_status ?? "Planning",
    tentative: saved.is_tentative,
    time: saved.scheduled_time ?? null,
    timezone: "Asia/Jakarta",
    title: saved.title,
    updatedAt: saved.updated_at,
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

export async function createDecisionAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const business = await requireCurrentBusiness();
  const parsed = decisionSchema.safeParse({
    assignedTo: read(formData, "assignedTo"),
    notes: read(formData, "notes"),
    projectId: read(formData, "projectId"),
    reviewerRegion: read(formData, "reviewerRegion"),
    status: read(formData, "status") || "needs_checking",
    targetDate: read(formData, "targetDate") || undefined,
    title: read(formData, "title"),
  });
  const requestId = z.string().uuid().safeParse(read(formData, "requestId"));
  if (!parsed.success || !requestId.success) return { ok: false, error: "Periksa kembali proyek, judul, dan tanggal keputusan." };
  const payload = parsed.data;
  const ledger = await createClient();
  const { data: project, error: projectError } = await ledger.from("projects").select("id").eq("business_id", business.id).eq("id", payload.projectId).maybeSingle();
  if (projectError) return { ok: false, error: "Proyek belum dapat diperiksa. Periksa koneksi dan coba lagi." };
  if (!project) return { ok: false, error: "Proyek tidak ditemukan." };
  const record = {
    id: requestId.data,
    assigned_to: payload.assignedTo || null,
    business_id: business.id,
    notes: payload.notes || null,
    project_id: payload.projectId,
    reviewer_region: payload.reviewerRegion || null,
    status: payload.status,
    target_date: payload.targetDate || null,
    title: payload.title,
  };
  const { error } = await ledger.from("project_decisions").insert(record);
  if (error) {
    // A response may be lost after commit. Retry the same id only when its
    // confirmed contents match the submitted draft in this business.
    const existing = await ledger.from("project_decisions")
      .select("id, business_id, project_id, title, assigned_to, reviewer_region, status, target_date, notes")
      .eq("business_id", business.id).eq("id", requestId.data).maybeSingle<typeof record>();
    if (!existing.data || Object.entries(record).some(([key, value]) => existing.data?.[key as keyof typeof record] !== value)) {
      return { ok: false, error: "Keputusan belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi tanpa mengubah isian." };
    }
  }
  revalidatePath("/decisions");
  revalidatePath(`/projects/${payload.projectId}`);
  return { ok: true };
}

export async function updateDecisionStatusAction(formData: FormData): Promise<{ ok: boolean; conflict?: boolean; error?: string; updatedAt?: string; currentStatus?: string }> {
  const business = await requireCurrentBusiness();
  const payload = decisionStatusSchema.parse({
    decisionId: read(formData, "decisionId"),
    projectId: read(formData, "projectId"),
    status: read(formData, "status"),
  });
  const ledger = await createClient();
  const updatedAt = read(formData, "updatedAt");
  if (!updatedAt) return { ok: false, error: "Versi keputusan tidak tersedia. Muat ulang halaman." };
  const { data, error } = await ledger.from("project_decisions").update({ status: payload.status })
    .eq("business_id", business.id).eq("project_id", payload.projectId).eq("id", payload.decisionId)
    .eq("updated_at", updatedAt).select("updated_at").maybeSingle<{ updated_at: string }>();
  if (error) return { ok: false, error: "Keputusan belum tersimpan. Periksa koneksi dan coba lagi." };
  if (!data) {
    const current = await ledger.from("project_decisions").select("updated_at, status")
      .eq("business_id", business.id).eq("project_id", payload.projectId).eq("id", payload.decisionId)
      .maybeSingle<{ updated_at: string; status: string }>();
    if (current.error) return { ok: false, error: "Data terbaru belum dapat dimuat. Coba lagi." };
    return { ok: false, conflict: true, updatedAt: current.data?.updated_at, currentStatus: current.data?.status,
      error: "Keputusan sudah berubah atau tidak lagi tersedia. Muat data terbaru sebelum menyimpan." };
  }
  revalidatePath("/decisions");
  revalidatePath(`/projects/${payload.projectId}`);
  return { ok: true, updatedAt: data.updated_at };
}

export async function createMaterialNeedAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const business = await requireCurrentBusiness();
  const parsed = materialNeedSchema.safeParse({
    name: read(formData, "name"),
    notes: read(formData, "notes"),
    projectId: read(formData, "projectId"),
    quantity: read(formData, "quantity"),
    status: read(formData, "status") || "planned",
    targetDate: read(formData, "targetDate") || undefined,
    unit: read(formData, "unit"),
  });
  const requestId = z.string().uuid().safeParse(read(formData, "requestId"));
  if (!parsed.success || !requestId.success) return { ok: false, error: "Periksa kembali proyek, bahan, jumlah, dan tanggal." };
  const payload = parsed.data;
  const ledger = await createClient();
  const { data: project, error: projectError } = await ledger.from("projects").select("id").eq("business_id", business.id).eq("id", payload.projectId).maybeSingle();
  if (projectError) return { ok: false, error: "Proyek belum dapat diperiksa. Periksa koneksi dan coba lagi." };
  if (!project) return { ok: false, error: "Proyek tidak ditemukan." };
  const record = {
    id: requestId.data,
    business_id: business.id,
    name: payload.name,
    notes: payload.notes || null,
    project_id: payload.projectId,
    quantity: payload.quantity ?? null,
    status: payload.status,
    target_date: payload.targetDate || null,
    unit: payload.unit || null,
  };
  const { error } = await ledger.from("project_material_needs").insert(record);
  if (error) {
    const existing = await ledger.from("project_material_needs").select("id, business_id, project_id, name, notes, quantity, status, target_date, unit")
      .eq("business_id", business.id).eq("id", requestId.data).maybeSingle<typeof record>();
    if (!existing.data || Object.entries(record).some(([key, value]) => {
      const current = existing.data?.[key as keyof typeof record];
      return key === "quantity" && current != null && value != null ? Number(current) !== Number(value) : current !== value;
    })) return { ok: false, error: "Kebutuhan bahan belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi tanpa mengubah isian." };
  }
  revalidatePath("/materials");
  revalidatePath(`/projects/${payload.projectId}`);
  return { ok: true };
}

export async function updateMaterialNeedStatusAction(formData: FormData): Promise<{ ok: boolean; conflict?: boolean; error?: string; updatedAt?: string; currentStatus?: string }> {
  const business = await requireCurrentBusiness();
  const payload = materialNeedStatusSchema.parse({
    needId: read(formData, "needId"),
    projectId: read(formData, "projectId"),
    status: read(formData, "status"),
  });
  const updatedAt = read(formData, "updatedAt");
  if (!updatedAt) return { ok: false, error: "Versi kebutuhan bahan tidak tersedia. Muat ulang halaman." };
  const ledger = await createClient();
  const { data, error } = await ledger.from("project_material_needs").update({ status: payload.status })
    .eq("business_id", business.id).eq("project_id", payload.projectId).eq("id", payload.needId)
    .eq("updated_at", updatedAt).select("updated_at").maybeSingle<{ updated_at: string }>();
  if (error) return { ok: false, error: "Kebutuhan bahan belum tersimpan. Periksa koneksi dan coba lagi." };
  if (!data) {
    const current = await ledger.from("project_material_needs").select("updated_at, status")
      .eq("business_id", business.id).eq("project_id", payload.projectId).eq("id", payload.needId)
      .maybeSingle<{ updated_at: string; status: string }>();
    if (current.error) return { ok: false, error: "Data terbaru belum dapat dimuat. Coba lagi." };
    return { ok: false, conflict: true, updatedAt: current.data?.updated_at, currentStatus: current.data?.status,
      error: "Kebutuhan bahan sudah berubah atau tidak lagi tersedia. Muat data terbaru sebelum menyimpan." };
  }
  revalidatePath("/materials");
  revalidatePath(`/projects/${payload.projectId}`);
  return { ok: true, updatedAt: data.updated_at };
}

export async function createProjectQualityCheckAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const parsed = qualityCheckSchema.safeParse({
    notes: read(formData, "notes"),
    projectId: read(formData, "projectId"),
    title: read(formData, "title"),
  });
  const requestId = z.string().uuid().safeParse(read(formData, "requestId"));
  if (!parsed.success || !requestId.success) return { ok: false, error: "Periksa kembali nama pemeriksaan dan proyek." };
  const payload = parsed.data;
  const ledger = await createClient();
  const project = await ledger.from("projects").select("id").eq("business_id", business.id).eq("id", payload.projectId).maybeSingle();
  if (project.error) return { ok: false, error: "Proyek belum dapat diperiksa. Coba lagi." };
  if (!project.data) return { ok: false, error: "Proyek tidak ditemukan." };
  const { data: existing, error: countError } = await ledger.from("project_quality_checks")
    .select("sort_order").eq("business_id", business.id).eq("project_id", payload.projectId).order("sort_order", { ascending: false }).limit(1).returns<Array<{ sort_order: number }>>();
  if (countError) return { ok: false, error: "Urutan pemeriksaan belum dapat dimuat. Coba lagi." };
  const record = {
    id: requestId.data,
    business_id: business.id,
    notes: payload.notes || null,
    project_id: payload.projectId,
    title: payload.title,
  };
  await ledger.from("project_quality_checks").insert({ ...record, sort_order: Number(existing?.[0]?.sort_order ?? 0) + 1 });
  const saved = await ledger.from("project_quality_checks").select("id, title, notes, sort_order, status, updated_at")
    .eq("business_id", business.id).eq("project_id", payload.projectId).eq("id", requestId.data)
    .maybeSingle<ProjectQualityCheckSnapshot>();
  const submittedFields = { id: record.id, title: record.title, notes: record.notes };
  if (saved.error || !saved.data || Object.entries(submittedFields).some(([key, value]) => saved.data?.[key as keyof ProjectQualityCheckSnapshot] !== value)) {
    return { ok: false, error: "Pemeriksaan belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi tanpa mengubah isian." };
  }
  revalidatePath(`/projects/${payload.projectId}`);
  return { ok: true, qualityCheck: saved.data };
}

export async function updateProjectQualityCheckAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const parsed = qualityCheckStatusSchema.safeParse({
    projectId: read(formData, "projectId"),
    qualityCheckId: read(formData, "qualityCheckId"),
    status: read(formData, "status"),
  });
  const updatedAt = read(formData, "updatedAt");
  if (!parsed.success || !updatedAt) return { ok: false, error: "Periksa status dan versi pemeriksaan." };
  const payload = parsed.data;
  const ledger = await createClient();
  const { data, error } = await ledger.from("project_quality_checks").update({ status: payload.status })
    .eq("business_id", business.id).eq("project_id", payload.projectId).eq("id", payload.qualityCheckId)
    .eq("updated_at", updatedAt).select("updated_at").maybeSingle<{ updated_at: string }>();
  if (error) return { ok: false, error: "Pemeriksaan belum tersimpan. Periksa koneksi dan coba lagi." };
  if (!data) {
    const current = await ledger.from("project_quality_checks").select("updated_at, status")
      .eq("business_id", business.id).eq("project_id", payload.projectId).eq("id", payload.qualityCheckId)
      .maybeSingle<{ updated_at: string; status: string }>();
    if (current.error) return { ok: false, error: "Data terbaru belum dapat dimuat. Coba lagi." };
    return { ok: false, conflict: true, updatedAt: current.data?.updated_at, currentStatus: current.data?.status,
      error: "Pemeriksaan sudah berubah atau tidak lagi tersedia. Muat data terbaru sebelum menyimpan." };
  }
  revalidatePath(`/projects/${payload.projectId}`);
  return { ok: true, updatedAt: data.updated_at };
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
  const expectedUpdatedAt = read(formData, "updatedAt");
  type MonthlyNotesRow = { focus: string; notes: string; updated_at: string };
  const { data: current, error: selectError } = await ledger.from("monthly_planning_notes")
    .select("id, focus, notes, updated_at").eq("business_id", business.id).eq("month", month)
    .maybeSingle<{ id: string } & MonthlyNotesRow>();
  if (selectError) return { error: "Catatan gagal disimpan. Silakan coba lagi.", status: 500 };
  const readCurrent = async () => ledger.from("monthly_planning_notes")
    .select("focus, notes, updated_at").eq("business_id", business.id).eq("month", month)
    .maybeSingle<MonthlyNotesRow>();
  const responseNotes = (row: MonthlyNotesRow) => ({ focus: row.focus, notes: row.notes, updatedAt: row.updated_at });
  const sameNotes = (row: Pick<MonthlyNotesRow, "focus" | "notes">) => row.focus === notes.focus && row.notes === notes.notes;

  if (current && !expectedUpdatedAt) {
    return { error: "Catatan bulan ini sudah ada. Muat data terbaru sebelum menyimpan.", status: 409, conflict: true, current: responseNotes(current) };
  }
  if (!current && expectedUpdatedAt) {
    return { error: "Catatan bulan ini tidak lagi tersedia. Periksa data terbaru sebelum menyimpan.", status: 409, conflict: true, current: null };
  }

  if (current) {
    const { data, error } = await ledger.from("monthly_planning_notes").update(notes)
      .eq("business_id", business.id).eq("id", current.id).eq("updated_at", expectedUpdatedAt)
      .select("focus, notes, updated_at").maybeSingle<MonthlyNotesRow>();
    if (error) return { error: "Catatan gagal disimpan. Silakan coba lagi.", status: 500 };
    if (data) {
      revalidatePath("/calendar");
      return { notes: responseNotes(data) };
    }
    const latest = await readCurrent();
    if (latest.error) return { error: "Data catatan terbaru belum dapat dimuat. Coba lagi.", status: 500 };
    if (latest.data && sameNotes(latest.data)) {
      revalidatePath("/calendar");
      return { notes: responseNotes(latest.data) };
    }
    return { error: "Catatan bulan ini sudah diubah. Periksa data terbaru sebelum menyimpan.", status: 409, conflict: true, current: latest.data ? responseNotes(latest.data) : null };
  }

  const inserted = await ledger.from("monthly_planning_notes").insert({ business_id: business.id, month, ...notes })
    .select("focus, notes, updated_at").maybeSingle<MonthlyNotesRow>();
  if (!inserted.error && inserted.data) {
    revalidatePath("/calendar");
    return { notes: responseNotes(inserted.data) };
  }
  const latest = await readCurrent();
  if (latest.error) return { error: "Catatan gagal disimpan. Silakan coba lagi.", status: 500 };
  if (latest.data && sameNotes(latest.data)) {
    revalidatePath("/calendar");
    return { notes: responseNotes(latest.data) };
  }
  if (latest.data) {
    return { error: "Catatan bulan ini sudah diubah. Periksa data terbaru sebelum menyimpan.", status: 409, conflict: true, current: responseNotes(latest.data) };
  }
  if (inserted.error) return { error: "Catatan gagal disimpan. Silakan coba lagi.", status: 500 };
  revalidatePath("/calendar");
  return { error: "Catatan gagal dikonfirmasi. Silakan coba lagi.", status: 500 };
}

