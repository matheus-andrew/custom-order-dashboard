import type { ProjectSummary } from "./project-finance";
import { isActiveProjectStatus, type ProjectStatus } from "./project-status";

export type ProjectHealthStatus =
  | "healthy"
  | "needs_collection"
  | "overspent"
  | "overdue"
  | "cancelled";

export type ProjectHealthTone = "success" | "warning" | "danger" | "info";

export type ProjectHealthInput = {
  deadlineDate: string | null;
  quotedAmount: number;
  status: ProjectStatus;
  summary: ProjectSummary;
  today?: Date;
};

export const projectHealthLabels: Record<ProjectHealthStatus, string> = {
  cancelled: "Dibatalkan",
  healthy: "Sehat",
  needs_collection: "Perlu ditagih",
  overdue: "Lewat deadline",
  overspent: "Biaya melewati harga",
};

export const projectHealthTones: Record<
  ProjectHealthStatus,
  ProjectHealthTone
> = {
  cancelled: "danger",
  healthy: "success",
  needs_collection: "warning",
  overdue: "danger",
  overspent: "danger",
};

export const projectHealthNextActions: Record<ProjectHealthStatus, string> = {
  cancelled: "Arsipkan proyek dan pastikan refund atau catatan pembatalan rapi.",
  healthy: "Lanjutkan produksi sesuai rencana dan catat pembayaran/pengeluaran baru.",
  needs_collection: "Follow up sisa pembayaran sebelum proyek masuk tahap delivery.",
  overdue: "Prioritaskan konfirmasi deadline dan jadwal penyelesaian dengan klien.",
  overspent: "Tinjau biaya, scope kerja, dan harga deal sebelum menambah pengeluaran.",
};

function toLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function toDeadlineDateKey(deadlineDate: string | null) {
  if (!deadlineDate) {
    return null;
  }

  const isoDateMatch = deadlineDate.match(/^\d{4}-\d{2}-\d{2}/);
  if (isoDateMatch) {
    return isoDateMatch[0];
  }

  const parsedDate = new Date(deadlineDate);
  if (Number.isNaN(parsedDate.getTime())) {
    return null;
  }

  return toLocalDateKey(parsedDate);
}

export function getProjectHealth({
  deadlineDate,
  quotedAmount,
  status,
  summary,
  today = new Date(),
}: ProjectHealthInput): ProjectHealthStatus {
  if (status === "cancelled") {
    return "cancelled";
  }

  if (summary.totalExpenses > quotedAmount || summary.marginPercent < 0) {
    return "overspent";
  }

  const active = isActiveProjectStatus(status);
  const deadlineKey = toDeadlineDateKey(deadlineDate);
  if (active && deadlineKey && deadlineKey < toLocalDateKey(today)) {
    return "overdue";
  }

  if (active && summary.balanceDue > 0) {
    return "needs_collection";
  }

  return "healthy";
}
