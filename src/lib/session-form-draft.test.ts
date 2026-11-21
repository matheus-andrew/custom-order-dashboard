import { describe, expect, it, vi } from "vitest";
import { captureSessionFormDraft } from "@/lib/session-form-draft";

describe("captureSessionFormDraft", () => {
  it("captures the first edited values and creates one request ID", () => {
    const formData = new FormData();
    formData.set("name", "Codex QA fabric");
    formData.set("quantity", "3");
    const createRequestId = vi.fn(() => "request-a");

    const draft = captureSessionFormDraft(null, formData, createRequestId);

    expect(draft).toEqual({
      requestId: "request-a",
      fields: { name: "Codex QA fabric", quantity: "3" },
      pending: false,
      error: null,
    });
    expect(createRequestId).toHaveBeenCalledOnce();
  });

  it("keeps the request ID and recovery message as the user revises the form", () => {
    const first = captureSessionFormDraft(null, new FormData(), () => "request-b");
    const edited = new FormData();
    edited.set("name", "Codex QA fabric revised");

    const draft = captureSessionFormDraft({
      ...first,
      error: "Status penyimpanan belum dapat dipastikan.",
    }, edited, () => "unused");

    expect(draft).toEqual({
      requestId: "request-b",
      fields: { name: "Codex QA fabric revised" },
      pending: false,
      error: "Status penyimpanan belum dapat dipastikan.",
    });
  });

  it("keeps a date-only first edit when input and change events capture the form", () => {
    const createRequestId = vi.fn(() => "request-date");
    const inputValues = new FormData();
    inputValues.set("targetDate", "2026-12-15");
    const inputDraft = captureSessionFormDraft(null, inputValues, createRequestId);

    const changeValues = new FormData();
    changeValues.set("targetDate", "2026-12-15");
    const draft = captureSessionFormDraft(inputDraft, changeValues, createRequestId);

    expect(draft.requestId).toBe("request-date");
    expect(draft.fields).toEqual({ targetDate: "2026-12-15" });
    expect(createRequestId).toHaveBeenCalledOnce();
  });
});
