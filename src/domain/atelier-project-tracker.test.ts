import { describe, expect, it } from "vitest";
import { nextProjectAgenda, productionStageProgress, type TrackerAgenda, type TrackerTask } from "./atelier-project-tracker";

const task: TrackerTask = {
  work_category: "Design",
  status: "pending",
  title: "Sketsa gaun",
  scheduled_dates: [],
  due_date: null,
  start_date: null,
  is_tentative: false,
};

const fitting: TrackerAgenda = {
  entry_type: "fitting",
  status: "scheduled",
  scheduled_at: "2026-11-18",
  scheduled_time: "14:00:00",
  title: null,
  is_tentative: true,
};

describe("atelier project tracker", () => {
  it("uses the project stage order, combines matching categories, and excludes skipped work", () => {
    const stages = productionStageProgress([
      { ...task, status: "done", work_category: "Design & Sketch" },
      { ...task, work_category: " design " },
      { ...task, status: "skipped" },
      { ...task, work_category: "Fitting" },
    ], "Client", null);

    expect(stages[0]).toEqual({ name: "Design", done: 1, total: 2 });
    expect(stages[1]).toEqual({ name: "Sampling", done: 0, total: 0 });
    expect(stages.at(-1)).toEqual({ name: "Fitting", done: 0, total: 1 });
    expect(productionStageProgress([], "Studio & Atelier", null).map((stage) => stage.name))
      .toEqual(["Schedule", "Invoicing", "Stock", "System", "Worker"]);
  });

  it("uses the imported content and studio categories without discarding unmatched work", () => {
    const content = productionStageProgress([
      { ...task, title: "Tulis script konten Look 2", work_category: "Content" },
      { ...task, title: "Post wedding gown Madeleine", work_category: "Social Media" },
    ], "Social Media & Marketing", null);
    expect(content.map(({ name, total }) => [name, total])).toEqual([["Script", 1], ["Shoot", 0], ["Editing", 0], ["Publish", 1]]);

    const studio = productionStageProgress([
      { ...task, title: "Susun jadwal", work_category: "Milestone", status: "done" },
      { ...task, title: "Rekrut beader", work_category: "Sampling" },
      { ...task, title: "Pesan beads sesuai sampel", work_category: "Sampling" },
    ], "Studio & Atelier", null);
    expect(studio[0]).toEqual({ name: "Schedule", done: 1, total: 1 });
    expect(studio[4]).toEqual({ name: "Worker", done: 0, total: 1 });
    expect(studio.at(-1)).toEqual({ name: "Sampling", done: 0, total: 1 });
  });

  it("picks the next future work date for a multi-day task and ignores closed items", () => {
    const agenda = nextProjectAgenda([
      { ...task, scheduled_dates: ["2026-11-15", "2026-11-20", "2026-11-17"] },
      { ...task, due_date: "2026-11-16", status: "done" },
    ], [{ ...fitting, scheduled_at: "2026-11-16", status: "cancelled" }, fitting], "2026-11-16");

    expect(agenda).toMatchObject({ date: "2026-11-17", title: "Sketsa gaun" });
  });

  it("orders same-day scheduled appointments before work without a time", () => {
    const agenda = nextProjectAgenda([{ ...task, due_date: "2026-11-18" }], [fitting], "2026-11-18");
    expect(agenda).toMatchObject({ date: "2026-11-18", time: "14:00:00", title: "Fitting", tentative: true });
    expect(nextProjectAgenda([], [{ ...fitting, status: "completed" }], "2026-11-18")).toBeUndefined();
  });
});
