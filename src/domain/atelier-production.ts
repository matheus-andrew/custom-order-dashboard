import type { ProjectTaskStatus } from "./atelier-workflow";

export const atelierProjectStatuses = [
  "Planning",
  "Sampling",
  "In Progress",
  "Hand Over",
  "Need Checking",
  "Waiting for Client",
  "Delayed",
  "Done",
] as const;

export const atelierProjectTypes = [
  "Client",
  "New Gown",
  "Previous Gown",
  "Sample & Collection",
  "Social Media & Marketing",
  "Website & Catalog",
  "Studio & Atelier",
] as const;
export const atelierWorkflows = ["Content", "Photoshoot", "Marketing"] as const;

export type AtelierProjectStatus = (typeof atelierProjectStatuses)[number];

export const atelierTaskStatuses = [
  "Confirmed",
  "Needs Checking",
  "In Progress",
  "Waiting for Client",
  "Done",
  "Trial Sample",
  "Planning",
  "Handover",
  "Need ACC",
  "Check",
  "Sampling",
  "Hand Over",
  "Delayed",
] as const;

export type AtelierTaskStatus = (typeof atelierTaskStatuses)[number];

export const atelierDecisionStatuses = [
  "tentative",
  "needs_checking",
  "approved",
  "changes_requested",
  "cancelled",
] as const;

export type AtelierDecisionStatus = (typeof atelierDecisionStatuses)[number];

export const atelierDecisionStatusLabels: Record<AtelierDecisionStatus, string> = {
  approved: "Disetujui",
  cancelled: "Dibatalkan",
  changes_requested: "Perlu revisi",
  needs_checking: "Perlu ditinjau",
  tentative: "Tentatif",
};

export const materialNeedStatuses = [
  "planned",
  "needs_checking",
  "unavailable",
  "ordered",
  "ready",
  "cancelled",
] as const;

export const projectQualityStatuses = ["pending", "passed", "failed", "waived"] as const;
export type ProjectQualityStatus = (typeof projectQualityStatuses)[number];
export type ProjectQualityCheckSnapshot = {
  id: string;
  notes: string | null;
  sort_order: number;
  status: ProjectQualityStatus;
  title: string;
  updated_at: string;
};
export const projectQualityStatusLabels: Record<ProjectQualityStatus, string> = {
  failed: "Perlu diperbaiki",
  passed: "Lulus pemeriksaan",
  pending: "Belum diperiksa",
  waived: "Tidak berlaku",
};

export type MaterialNeedStatus = (typeof materialNeedStatuses)[number];

export const materialNeedStatusLabels: Record<MaterialNeedStatus, string> = {
  cancelled: "Dibatalkan",
  needs_checking: "Perlu dicek",
  ordered: "Dipesan",
  planned: "Direncanakan",
  ready: "Siap",
  unavailable: "Belum tersedia",
};

export function normalizeAtelierProjectStatus(status: string): AtelierProjectStatus {
  return atelierProjectStatuses.find((candidate) => candidate === status) ?? "Planning";
}

export function normalizeAtelierTaskStatus(status: string): AtelierTaskStatus {
  return atelierTaskStatuses.find((candidate) => candidate === status) ?? "Planning";
}

export function mapAtelierTaskStatus(status: AtelierTaskStatus): ProjectTaskStatus {
  if (status === "Done" || status === "Handover" || status === "Hand Over") {
    return "done";
  }

  if (status === "In Progress" || status === "Needs Checking" || status === "Check") {
    return "in_progress";
  }

  return "pending";
}

export function atelierStatusFromTaskStatus(status: ProjectTaskStatus): AtelierTaskStatus {
  if (status === "done") return "Done";
  if (status === "in_progress") return "In Progress";
  if (status === "skipped") return "Delayed";
  return "Planning";
}

export function formatCalendarDate(value: string, options?: Intl.DateTimeFormatOptions) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    ...options,
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function toCalendarDateKey(value: string | Date) {
  if (!(value instanceof Date)) return value.slice(0, 10);
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function monthGridDays(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const firstDay = new Date(Date.UTC(year, monthNumber - 1, 1));
  const offset = firstDay.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const total = Math.ceil((offset + daysInMonth) / 7) * 7;

  return Array.from({ length: total }, (_, index) => {
    const day = index - offset + 1;
    const date = new Date(Date.UTC(year, monthNumber - 1, day));
    return {
      date: date.toISOString().slice(0, 10),
      inMonth: day > 0 && day <= daysInMonth,
    };
  });
}

export function shiftMonth(month: string, offset: number) {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber - 1 + offset, 1)).toISOString().slice(0, 7);
}

export function currentJakartaMonth() {
  const parts = new Intl.DateTimeFormat("en", {
    month: "2-digit",
    timeZone: "Asia/Jakarta",
    year: "numeric",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  return `${year}-${month}`;
}

export function currentJakartaDate() {
  const parts = new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Jakarta",
    year: "numeric",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((candidate) => candidate.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
