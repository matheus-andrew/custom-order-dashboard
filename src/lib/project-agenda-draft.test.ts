import { describe, expect, it, vi } from "vitest";
import { captureProjectAgendaDraft } from "@/lib/project-agenda-draft";

describe("captureProjectAgendaDraft", () => {
  it("creates a request ID and retains the first unsent agenda fields", () => {
    const formData = new FormData();
    formData.set("projectId", "project-a");
    formData.set("title", "Fitting pertama");
    formData.set("scheduledAt", "2026-11-30");
    const createRequestId = vi.fn(() => "request-a");

    const draft = captureProjectAgendaDraft(null, formData, createRequestId);

    expect(draft).toEqual({
      requestId: "request-a",
      fields: { projectId: "project-a", title: "Fitting pertama", scheduledAt: "2026-11-30" },
      pending: false,
      error: null,
    });
    expect(createRequestId).toHaveBeenCalledOnce();
  });

  it("keeps the same request ID while later edits update fields", () => {
    const createRequestId = vi.fn(() => "request-b");
    const firstData = new FormData();
    firstData.set("title", "Fitting pertama");
    const first = captureProjectAgendaDraft(null, firstData, createRequestId);
    const changedData = new FormData();
    changedData.set("title", "Fitting kedua");

    const changed = captureProjectAgendaDraft(first, changedData, createRequestId);

    expect(changed.requestId).toBe("request-b");
    expect(changed.fields).toEqual({ title: "Fitting kedua" });
    expect(createRequestId).toHaveBeenCalledOnce();
  });

  it("preserves an existing recovery message while the draft changes", () => {
    const formData = new FormData();
    formData.set("title", "Fitting revisi");

    const draft = captureProjectAgendaDraft({
      requestId: "request-c",
      fields: { title: "Fitting awal" },
      pending: false,
      error: "Respons belum dapat dipastikan.",
    }, formData, () => "unused");

    expect(draft.requestId).toBe("request-c");
    expect(draft.fields.title).toBe("Fitting revisi");
    expect(draft.error).toBe("Respons belum dapat dipastikan.");
  });
});
