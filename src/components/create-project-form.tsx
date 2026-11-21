"use client";

import { useLayoutEffect, useRef, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { captureTemporalInputDraft, useRefreshSessionResource, useSessionDraft } from "@/components/session-resource-provider";
import AppLink from "@/components/app-link";
type CreateProjectDraftData = { existingProjectId?: string };

const draftKey = "project:create";
const controlledFields = new Set(["requestId", "estimatedCostAmount", "manualEstimatedCostAmountDraft", "manualQuotedAmountDraft", "estimationMode", "quotationPayload", "quotedAmount"]);

export function CreateProjectForm({ children }: { children: ReactNode }) {
  const router = useRouter();
  const refreshResource = useRefreshSessionResource();
  const { draft, setDraft, clearDraft, captureForm } = useSessionDraft<CreateProjectDraftData>(draftKey);
  const formRef = useRef<HTMLFormElement>(null);
  const restored = useRef(false);
  const submitting = useRef(false);
  const [pending, startTransition] = useTransition();

  useLayoutEffect(() => {
    if (restored.current || !draft || !formRef.current) return;
    restored.current = true;
    for (const [name, value] of Object.entries(draft.fields)) {
      if (controlledFields.has(name)) continue;
      const input = formRef.current.elements.namedItem(name);
      if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement || input instanceof HTMLSelectElement) input.value = value;
    }
  }, [draft]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || draft?.pending || draft?.completed || draft?.data?.existingProjectId) return;
    submitting.current = true;
    const form = event.currentTarget;
    const data = new FormData(form);
    const requestId = draft?.requestId ?? crypto.randomUUID();
    const fields = Object.fromEntries([...data].map(([name, value]) => [name, String(value)]));
    data.set("requestId", requestId);
    setDraft({ requestId, fields: { ...fields, requestId }, pending: true, error: null });
    startTransition(async () => {
      try {
        const result = await import("@/app/(app)/projects/actions").then(module => module.createProjectAction(data));
        if (!result.ok) {
          setDraft({ requestId, fields: { ...fields, requestId }, pending: false, error: result.error, data: "projectId" in result ? { existingProjectId: result.projectId } : undefined, uncertain: "uncertain" in result ? result.uncertain : false });
          return;
        }
        void refreshResource("/api/projects");
        if (form.isConnected) { clearDraft(); router.push(`/projects/${result.projectId}`); }
        else setDraft({ requestId, fields: { ...fields, requestId }, pending: false, error: null, completed: true, data: { existingProjectId: result.projectId } });
      } catch {
        setDraft({ requestId, fields: { ...fields, requestId }, pending: false, error: "Status penyimpanan belum dapat dipastikan. Coba simpan ulang dengan isian yang sama.", uncertain: true });
      } finally { submitting.current = false; }
    });
  }

  const isPending = pending || Boolean(draft?.pending);
  const locked = isPending || Boolean(draft?.completed) || Boolean(draft?.uncertain) || Boolean(draft?.data?.existingProjectId);
  function captureFormDraft(form: HTMLFormElement) {
    if (locked) return;
    captureForm(form, (captured) => ({ requestId: captured.requestId }));
  }

  return <form ref={formRef} className="card form-grid" onSubmit={submit} onChange={event => {
    captureFormDraft(event.currentTarget);
  }} onInput={event => captureTemporalInputDraft(event, captureFormDraft)}>
    <input name="requestId" type="hidden" value={draft?.requestId ?? ""} readOnly />
    <div inert={locked} style={{ display: "contents" }}>{children}</div>
    {draft?.error ? <p className="status status-warning field-full" role="alert">{draft.error}</p> : null}
    {draft?.completed && draft.data?.existingProjectId ? <p className="field-full" role="status">Proyek tersimpan saat Anda berpindah halaman. <AppLink href={`/projects/${draft.data.existingProjectId}`}>Buka proyek</AppLink></p> : null}
    {draft?.data?.existingProjectId && !draft.completed ? <p className="field-full" role="alert">{draft.error} <AppLink href={`/projects/${draft.data.existingProjectId}`}>Periksa proyek</AppLink></p> : null}
    <div className="form-actions field-full">
      {draft?.completed ? <button className="button-secondary" type="button" onClick={() => { clearDraft(); router.push("/projects"); }}>Kembali ke proyek</button>
        : draft?.uncertain ? <button className="button" disabled={isPending} type="button" onClick={() => formRef.current?.requestSubmit()}>{isPending ? "Menyimpan…" : "Coba simpan ulang"}</button>
        : <button className="button" disabled={isPending} type="submit">{isPending ? "Menyimpan…" : "Simpan Proyek"}</button>}
    </div>
  </form>;
}
