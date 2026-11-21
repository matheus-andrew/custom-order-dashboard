import type { TimelineEntryStatus, TimelineEntryType } from "@/domain/atelier-workflow";

export type CalendarEvent = {
  agendaStatus?: TimelineEntryStatus;
  date: string;
  entryType?: TimelineEntryType;
  id: string;
  notes?: string | null;
  projectId: string;
  role: string | null;
  status: string;
  tentative: boolean;
  time: string | null;
  timezone?: string;
  title: string;
  updatedAt?: string;
};

export type CalendarFilters = { project?: string; role?: string; status?: string };

export type CalendarLocation = CalendarFilters & { month: string; selected?: string; error?: string };

export type CalendarMonth = {
  month: string;
  projects: { id: string; name: string; atelier_status: string | null }[];
  roleOptions: string[];
  events: CalendarEvent[];
  notes: { focus: string; notes: string; updatedAt: string } | null;
};

export type CalendarScheduleKind = "task" | "agenda";

export type CalendarSaveResult = { events: CalendarEvent[]; error?: never; status?: never } | { error: string; status?: 401 | 403; events?: never };

export function isCalendarMonth(value: string | null): value is string {
  return value !== null && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function calendarLocation(params: URLSearchParams, today: string): CalendarLocation {
  const requestedMonth = params.get("month");
  const month = isCalendarMonth(requestedMonth) ? requestedMonth : today.slice(0, 7);
  const requestedDate = params.get("selected");
  return {
    month,
    selected: requestedDate?.startsWith(`${month}-`) && /^\d{4}-\d{2}-(0[1-9]|[12]\d|3[01])$/.test(requestedDate) ? requestedDate : undefined,
    project: params.get("project") || undefined,
    role: params.get("role") || undefined,
    status: params.get("status") || undefined,
    error: params.get("error") || undefined,
  };
}

export function calendarMonthTitle(month: string) {
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${month}-01T00:00:00Z`));
}
