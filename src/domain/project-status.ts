export const projectStatuses = [
  "inquiry",
  "quoted",
  "deposit_paid",
  "materials_bought",
  "in_production",
  "fitting_or_revision",
  "ready",
  "delivered",
  "completed",
  "cancelled",
] as const;

export type ProjectStatus = (typeof projectStatuses)[number];

export const projectStatusLabels: Record<ProjectStatus, string> = {
  cancelled: "Dibatalkan",
  completed: "Selesai",
  delivered: "Delivered",
  deposit_paid: "Deposit masuk",
  fitting_or_revision: "Fitting / revisi",
  in_production: "Dalam produksi",
  inquiry: "Inquiry",
  materials_bought: "Bahan dibeli",
  quoted: "Sudah quote",
  ready: "Siap",
};

export function isActiveProjectStatus(status: ProjectStatus) {
  return !["completed", "cancelled"].includes(status);
}
