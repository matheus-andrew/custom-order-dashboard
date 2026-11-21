import type { SessionDraft } from "@/lib/session-resources";

export function captureProjectAgendaDraft(
  existing: SessionDraft | null,
  formData: FormData,
  createRequestId: () => string,
): SessionDraft {
  return {
    requestId: existing?.requestId ?? createRequestId(),
    fields: Object.fromEntries([...formData].map(([name, value]) => [name, String(value)])),
    pending: false,
    error: existing?.error ?? null,
  };
}
