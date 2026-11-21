import type { SessionDraft } from "@/lib/session-resources";

export function captureSessionFormDraft<Data = unknown>(
  existing: SessionDraft<Data> | null,
  formData: FormData,
  createRequestId: () => string,
): SessionDraft<Data> {
  return {
    ...(existing ?? {}),
    requestId: existing?.requestId ?? createRequestId(),
    fields: Object.fromEntries([...formData].map(([name, value]) => [name, String(value)])),
    pending: false,
    error: existing?.error ?? null,
  };
}
