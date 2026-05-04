export const timelineEntryTypes = [
  "fitting",
  "revision",
  "approval",
  "delivery_prep",
  "pickup_delivery",
  "note",
] as const;

export type TimelineEntryType = (typeof timelineEntryTypes)[number];

export const timelineEntryTypeLabels: Record<TimelineEntryType, string> = {
  approval: "Approval",
  delivery_prep: "Persiapan delivery",
  fitting: "Fitting",
  note: "Catatan",
  pickup_delivery: "Pickup / delivery",
  revision: "Revisi",
};

export const timelineEntryStatuses = [
  "scheduled",
  "completed",
  "cancelled",
] as const;

export type TimelineEntryStatus = (typeof timelineEntryStatuses)[number];

export const timelineEntryStatusLabels: Record<TimelineEntryStatus, string> = {
  cancelled: "Dibatalkan",
  completed: "Selesai",
  scheduled: "Terjadwal",
};

export const projectTaskStatuses = [
  "pending",
  "in_progress",
  "done",
  "skipped",
] as const;

export type ProjectTaskStatus = (typeof projectTaskStatuses)[number];

export const projectTaskStatusLabels: Record<ProjectTaskStatus, string> = {
  done: "Selesai",
  in_progress: "Dikerjakan",
  pending: "Belum mulai",
  skipped: "Dilewati",
};

export const defaultProjectTasks = [
  "Brief dan quote",
  "Ukur klien",
  "Beli bahan",
  "Potong pola",
  "Jahit",
  "Payet / vendor work",
  "Fitting",
  "Revisi",
  "Finishing",
  "Tagih pelunasan",
  "Delivery / pickup",
] as const;

export type ProjectTaskForProgress = {
  status: ProjectTaskStatus;
};

export function calculateChecklistProgress(tasks: ProjectTaskForProgress[]) {
  const activeTasks = tasks.filter((task) => task.status !== "skipped");
  const doneTasks = activeTasks.filter((task) => task.status === "done");
  const total = activeTasks.length;
  const done = doneTasks.length;

  return {
    done,
    percent: total === 0 ? 0 : Math.round((done / total) * 100),
    total,
  };
}
