import "server-only";
import type { CalendarMonth } from "@/domain/calendar";
import { toCalendarDateKey } from "@/domain/atelier-production";
import { timelineEntryTypes, timelineEntryTypeLabels } from "@/domain/atelier-workflow";
import { createClient } from "@/lib/neon/server";

type ProjectRow = {
  atelier_owner: string | null;
  atelier_status: string | null;
  id: string;
  name: string;
};

type TaskRow = {
  assigned_role: string | null;
  due_date: string | Date | null;
  id: string;
  is_tentative: boolean;
  project_id: string;
  scheduled_dates: Array<string | Date>;
  start_date: string | Date | null;
  status: "pending" | "in_progress" | "done" | "skipped";
  title: string;
};

type AgendaRow = {
  assigned_role: string | null;
  entry_type: (typeof timelineEntryTypes)[number];
  id: string;
  is_tentative: boolean;
  project_id: string;
  scheduled_at: string | Date | null;
  scheduled_time: string | null;
  status: "scheduled" | "completed" | "cancelled";
  title: string | null;
};

type MonthNoteRow = { focus: string; id: string; month: string; notes: string; updated_at: string };

export async function readCalendarMonth(businessId: string, month: string, ledger?: Awaited<ReturnType<typeof createClient>>): Promise<CalendarMonth> {
  ledger ??= await createClient();
  const [projectsResult, tasksResult, agendaResult, notesResult] = await Promise.all([
    ledger.from("projects").select("id, name, atelier_status, atelier_owner")
      .eq("business_id", businessId).order("name", { ascending: true }).returns<ProjectRow[]>(),
    ledger.from("project_tasks").select("id, project_id, title, status, assigned_role, start_date, due_date, scheduled_dates, is_tentative")
      .eq("business_id", businessId).order("due_date", { ascending: true }).returns<TaskRow[]>(),
    ledger.from("project_timeline_entries").select("id, project_id, title, entry_type, scheduled_at, scheduled_time, assigned_role, status, is_tentative")
      .eq("business_id", businessId).order("scheduled_at", { ascending: true }).returns<AgendaRow[]>(),
    ledger.from("monthly_planning_notes").select("id, month, focus, notes, updated_at")
      .eq("business_id", businessId).eq("month", `${month}-01`).maybeSingle<MonthNoteRow>(),
  ]);
  const error = projectsResult.error ?? tasksResult.error ?? agendaResult.error ?? notesResult.error;
  if (error) throw new Error(error.message);

  const projects = projectsResult.data ?? [];
  const tasks = tasksResult.data ?? [];
  const agenda = agendaResult.data ?? [];
  const projectById = new Map(projects.map((project) => [project.id, project]));
  const roleOptions = [...new Set([
    ...tasks.map((task) => task.assigned_role),
    ...agenda.map((entry) => entry.assigned_role),
    ...projects.map((project) => project.atelier_owner),
  ].filter((role): role is string => Boolean(role?.trim())))].sort();
  const taskEvents = tasks.flatMap((task) => {
    const fallbackDate = task.due_date ?? task.start_date;
    const dates = task.scheduled_dates?.length
      ? task.scheduled_dates.map(toCalendarDateKey)
      : fallbackDate
        ? [toCalendarDateKey(fallbackDate)]
        : [];
    return dates.map((date) => ({
      date,
      id: `${task.id}:${date}`,
      projectId: task.project_id,
      role: task.assigned_role,
      status: projectById.get(task.project_id)?.atelier_status ?? "Planning",
      tentative: task.is_tentative,
      time: null,
      title: task.title,
    }));
  });
  const agendaEvents = agenda.flatMap((entry) => entry.scheduled_at ? [{
    date: toCalendarDateKey(entry.scheduled_at),
    id: entry.id,
    projectId: entry.project_id,
    role: entry.assigned_role,
    status: projectById.get(entry.project_id)?.atelier_status ?? "Planning",
    tentative: entry.is_tentative,
    time: entry.scheduled_time,
    title: entry.title || timelineEntryTypeLabels[entry.entry_type],
  }] : []);
  const events = [...taskEvents, ...agendaEvents].filter((event) => event.date.startsWith(`${month}-`));
  return {
    month,
    projects: projects.map(({ id, name, atelier_status }) => ({ id, name, atelier_status })),
    roleOptions,
    events,
    notes: notesResult.data ? {
      focus: notesResult.data.focus,
      notes: notesResult.data.notes,
      updatedAt: notesResult.data.updated_at,
    } : null,
  };
}
