import { toCalendarDateKey } from "./atelier-production";
import { timelineEntryTypeLabels, type ProjectTaskStatus, type TimelineEntryStatus, type TimelineEntryType } from "./atelier-workflow";

export type TrackerTask = {
  work_category: string | null;
  status: ProjectTaskStatus;
  title: string;
  scheduled_dates: (string | Date)[] | null;
  start_date: string | Date | null;
  due_date: string | Date | null;
  is_tentative: boolean;
};

export type TrackerAgenda = {
  entry_type: TimelineEntryType;
  title: string | null;
  status: TimelineEntryStatus;
  scheduled_at: string | Date | null;
  scheduled_time: string | null;
  is_tentative: boolean;
};

const garmentStages = ["Design", "Sampling", "Pattern", "Sewing", "Beading", "Finishing", "Quality Check"];
const studioStages = ["Schedule", "Invoicing", "Stock", "System", "Worker"];
const contentStages = ["Script", "Shoot", "Editing", "Publish"];
const garmentCategoryAliases: Record<string, string> = {
  "design & sketch": "Design",
  "beads & appliqué": "Beading",
  "quality check and control": "Quality Check",
};

function stageOrder(projectType: string | null, workflow: string | null) {
  if (projectType === "Studio & Atelier") return studioStages;
  if (projectType === "Website & Catalog") return ["Milestone"];
  if (projectType === "Social Media & Marketing" || workflow === "Content") return contentStages;
  if (workflow) return [];
  return projectType ? garmentStages : [];
}

function stageForTask(task: TrackerTask, order: string[]) {
  const category = task.work_category?.trim();
  const key = category?.toLowerCase() ?? "";
  const title = task.title.trim().toLowerCase();

  if (order === garmentStages && Object.hasOwn(garmentCategoryAliases, key)) return garmentCategoryAliases[key];
  if (order === studioStages) {
    if (key === "milestone" && /^susun jadwal\b/.test(title)) return "Schedule";
    if (key === "sampling" && /^rekrut\b/.test(title)) return "Worker";
  }
  if (order === contentStages && (key === "content" || key === "social media")) {
    if (/\bscript\b/.test(title)) return "Script";
    if (/^(shoot|foto|rekam)\b/.test(title)) return "Shoot";
    if (/^(edit|editing)\b/.test(title)) return "Editing";
    if (/^(post|publish|upload|unggah)\b/.test(title)) return "Publish";
  }

  return category || (order.length === 1 ? order[0] : "Tanpa tahap");
}

export function productionStageProgress(tasks: TrackerTask[], projectType: string | null, workflow: string | null) {
  const order = stageOrder(projectType, workflow);
  const stages = new Map(order.map((name) => [name.toLowerCase(), { name, done: 0, total: 0 }]));

  for (const task of tasks) {
    if (task.status === "skipped") continue;
    const name = stageForTask(task, order);
    const key = name.toLowerCase();
    const stage = stages.get(key) ?? { name, done: 0, total: 0 };
    stage.total += 1;
    if (task.status === "done") stage.done += 1;
    stages.set(key, stage);
  }

  return [...stages.values()];
}

type UpcomingItem = { date: string; time: string | null; title: string; tentative: boolean };

export function nextProjectAgenda(tasks: TrackerTask[], agenda: TrackerAgenda[], today: string): UpcomingItem | undefined {
  const candidates: UpcomingItem[] = [];

  for (const task of tasks) {
    if (task.status === "done" || task.status === "skipped") continue;
    const fallback = task.due_date ?? task.start_date;
    const dates = task.scheduled_dates?.length ? task.scheduled_dates : fallback ? [fallback] : [];
    const date = dates.map(toCalendarDateKey).filter((value) => value >= today).sort()[0];
    if (date) candidates.push({ date, title: task.title, time: null, tentative: task.is_tentative });
  }

  for (const entry of agenda) {
    if (entry.status !== "scheduled" || !entry.scheduled_at) continue;
    const date = toCalendarDateKey(entry.scheduled_at);
    if (date >= today) candidates.push({ date, title: entry.title || timelineEntryTypeLabels[entry.entry_type], time: entry.scheduled_time, tentative: entry.is_tentative });
  }

  return candidates.sort((a, b) => a.date.localeCompare(b.date)
    || (a.time ?? "24:00").localeCompare(b.time ?? "24:00")
    || a.title.localeCompare(b.title, "id"))[0];
}
