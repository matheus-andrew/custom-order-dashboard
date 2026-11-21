"use client";

import { useLayoutEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { updateProjectAction } from "@/app/(app)/projects/actions";
import { useRefreshSessionResource, useSessionDraft } from "@/components/session-resource-provider";
type UpdateProjectDraftData = {
  existingProjectId?: string;
  latestProject?: { version: string; name: string; status: string; quotedAmount: number; estimatedCostAmount: number };
  latestCosting?: { version: string; notes: string | null; rentMultiplier: number; sellMultiplier: number; targetMarginPercent: number } | null;
};

const controlledFields = new Set(["projectId", "version", "costingVersion", "estimatedCostAmount", "manualEstimatedCostAmountDraft", "manualQuotedAmountDraft", "estimationMode", "quotationPayload", "quotedAmount"]);

export function UpdateProjectForm({ projectId, initialVersion, initialCostingVersion, children }: { projectId: string; initialVersion: string; initialCostingVersion: string; children: ReactNode }) {
  const router = useRouter();
  const refreshResource = useRefreshSessionResource();
  const { draft, setDraft, clearDraft } = useSessionDraft<UpdateProjectDraftData>(`project:update:${projectId}`);
  const formRef = useRef<HTMLFormElement>(null);
  const restored = useRef(false);
  const submitting = useRef(false);
  const [version, setVersion] = useState(draft?.fields.version ?? initialVersion);
  const [costingVersion, setCostingVersion] = useState(draft?.fields.costingVersion ?? initialCostingVersion);
  const [pending, startTransition] = useTransition();

  useLayoutEffect(() => {
    if (restored.current || !draft || !formRef.current) return;
    restored.current = true;
    for (const [name, value] of Object.entries(draft.fields)) {
      if (controlledFields.has(name)) continue;
      const control = formRef.current.elements.namedItem(name);
      if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement || control instanceof HTMLSelectElement) control.value = value;
    }
  }, [draft]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || draft?.pending || draft?.uncertain || draft?.data?.latestProject || draft?.completed) return;
    submitting.current = true;
    const form = event.currentTarget;
    const data = new FormData(form);
    data.set("version", version);
    data.set("costingVersion", costingVersion);
    const requestId = draft?.requestId ?? crypto.randomUUID();
    const fields = Object.fromEntries([...data].map(([name, value]) => [name, String(value)]));
    setDraft({ requestId, fields, pending: true, error: null });
    startTransition(async () => {
      try {
        const result = await updateProjectAction(data);
        if (!result.ok) {
          const latestProject = "latestProject" in result ? result.latestProject : undefined;
          const latestCosting = "latestCosting" in result ? result.latestCosting : undefined;
          const data = latestProject
            ? { latestProject, ...("latestCosting" in result ? { latestCosting } : {}) }
            : "latestCosting" in result
              ? { latestCosting }
              : undefined;
          setDraft({ requestId, fields, pending: false, error: result.error, uncertain: "uncertain" in result ? result.uncertain : false, data });
          return;
        }
        void refreshResource("/api/projects");
        if (form.isConnected) { clearDraft(); router.push(`/projects/${result.projectId}`); }
        else setDraft({ requestId, fields, pending: false, error: null, completed: true, data: { existingProjectId: result.projectId } });
      } catch {
        setDraft({ requestId, fields, pending: false, error: "Status penyimpanan belum dapat dipastikan. Coba ulang dengan isian yang sama.", uncertain: true });
      } finally { submitting.current = false; }
    });
  }

  const isPending = pending || Boolean(draft?.pending);
  const hasLatestCosting = Boolean(draft?.data && Object.prototype.hasOwnProperty.call(draft.data, "latestCosting"));
  const locked = isPending || Boolean(draft?.uncertain) || Boolean(draft?.data?.latestProject) || hasLatestCosting || Boolean(draft?.completed);
  function useLatestVersion() {
    if (!draft || (!draft.data?.latestProject && !hasLatestCosting)) return;
    const latest = draft.data?.latestProject;
    const latestCosting = draft.data?.latestCosting;
    if (latest) setVersion(latest.version);
    if (hasLatestCosting) setCostingVersion(latestCosting?.version ?? "");
    setDraft({ ...draft, fields: { ...draft.fields, version: latest?.version ?? version, costingVersion: hasLatestCosting ? latestCosting?.version ?? "" : costingVersion }, pending: false, error: "Versi terbaru dimuat. Isian Anda dipertahankan; periksa lalu simpan kembali.", data: undefined });
    router.refresh();
  }

  return <form ref={formRef} className="card form-grid" onSubmit={submit} onChange={event => {
    if (locked) return;
    const fields = Object.fromEntries([...new FormData(event.currentTarget)].map(([name, value]) => [name, String(value)]));
    fields.projectId = projectId;
    fields.version = version;
    fields.costingVersion = costingVersion;
    setDraft({ requestId: draft?.requestId ?? crypto.randomUUID(), fields, pending: false, error: null });
  }}>
    <input name="projectId" type="hidden" value={projectId} readOnly />
    <input name="version" type="hidden" value={version} readOnly />
    <input name="costingVersion" type="hidden" value={costingVersion} readOnly />
    <div inert={locked} style={{ display: "contents" }}>{children}</div>
    {draft?.error ? <p className="status status-warning field-full" role="alert">{draft.error}</p> : null}
    {draft?.data?.latestProject ? <div className="status status-warning field-full" role="alert">
      <p>Versi terbaru: <strong>{draft.data.latestProject.name}</strong> · status {draft.data.latestProject.status} · quotation Rp{draft.data.latestProject.quotedAmount.toLocaleString("id-ID")} · estimasi biaya Rp{draft.data.latestProject.estimatedCostAmount.toLocaleString("id-ID")}.</p>
    </div> : null}
    {hasLatestCosting ? <div className="status status-warning field-full" role="alert">
      <p>Quotation terbaru: {draft?.data?.latestCosting ? `rent multiplier ${draft.data.latestCosting.rentMultiplier} · sell multiplier ${draft.data.latestCosting.sellMultiplier} · target margin ${draft.data.latestCosting.targetMarginPercent}% · ${draft.data.latestCosting.notes || "tanpa catatan"}` : "quotation sebelumnya sudah tidak tersedia."}</p>
    </div> : null}
    {(draft?.data?.latestProject || hasLatestCosting) ? <button className="button-secondary field-full" onClick={useLatestVersion} type="button">Muat versi terbaru, pertahankan isian</button> : null}
    {draft?.completed && draft.data?.existingProjectId ? <p className="field-full" role="status">Perubahan proyek tersimpan saat Anda berpindah halaman. <a href={`/projects/${draft.data.existingProjectId}`}>Buka proyek</a></p> : null}
    <div className="form-actions field-full">
      {draft?.uncertain ? <button className="button" disabled={isPending} type="button" onClick={() => formRef.current?.requestSubmit()}>{isPending ? "Menyimpan…" : "Coba simpan ulang"}</button>
        : <button className="button" disabled={locked} type="submit">{isPending ? "Menyimpan…" : "Simpan Perubahan"}</button>}
    </div>
  </form>;
}
