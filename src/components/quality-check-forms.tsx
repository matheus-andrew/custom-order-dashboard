"use client";

import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createProjectQualityCheckAction, updateProjectQualityCheckAction } from "@/app/(app)/workspace/actions";
import { useRefreshSessionResource, useSessionDraft } from "@/components/session-resource-provider";
import { projectQualityStatusLabels, projectQualityStatuses, type ProjectQualityCheckSnapshot, type ProjectQualityStatus } from "@/domain/atelier-production";

export function QualityCheckStatusForm({ onSaved, projectId, checkId, title, status, updatedAt }: { onSaved?: (status: ProjectQualityStatus, updatedAt: string) => void; projectId: string; checkId: string; title: string; status: ProjectQualityStatus; updatedAt: string }) {
  const router = useRouter();
  const refresh = useRefreshSessionResource();
  const [value, setValue] = useState(status);
  const [version, setVersion] = useState(updatedAt);
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState<{ updatedAt?: string; status?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || conflict) return;
    submitting.current = true;
    const data = new FormData(event.currentTarget); setMessage("");
    setSaving(true);
    void (async () => {
      try {
        const result = await updateProjectQualityCheckAction(data);
        if (!result.ok) {
          setConflict(result.conflict ? { updatedAt: result.updatedAt, status: result.currentStatus } : null);
          setMessage(result.error ?? "Pemeriksaan belum tersimpan."); return;
        }
        if (result.updatedAt) {
          setVersion(result.updatedAt);
          onSaved?.(value, result.updatedAt);
        }
        setMessage("Tersimpan."); void refresh("/api/projects"); router.refresh();
      } catch { setMessage("Penyimpanan belum dapat dipastikan. Periksa koneksi dan coba lagi."); }
      finally { submitting.current = false; setSaving(false); }
    })();
  }
  const pending = saving;
  return <div><form className="inline-form" onSubmit={submit}>
    <input name="projectId" type="hidden" value={projectId} /><input name="qualityCheckId" type="hidden" value={checkId} /><input name="updatedAt" type="hidden" value={version} />
    <select aria-label={`Status ${title}`} className="input" disabled={pending} name="status" value={value} onChange={event => setValue(event.target.value as ProjectQualityStatus)}>{projectQualityStatuses.map(item => <option key={item} value={item}>{projectQualityStatusLabels[item]}</option>)}</select>
    <button className="button-secondary" disabled={pending || Boolean(conflict)} type="submit">{pending ? "Menyimpan…" : "Update"}</button>
  </form>
  {message ? <p className="muted" role={conflict ? "alert" : "status"}>{message}</p> : null}
  {conflict?.status && projectQualityStatuses.some(item => item === conflict.status) ? <p className="muted">Status terbaru: {projectQualityStatusLabels[conflict.status as ProjectQualityStatus]}</p> : null}
  {conflict?.updatedAt ? <button className="button-secondary" type="button" onClick={() => { setVersion(conflict.updatedAt!); setConflict(null); setMessage("Data terbaru ditampilkan. Periksa pilihan Anda sebelum menyimpan."); router.refresh(); }}>Muat data terbaru</button> : null}
  </div>;
}

export function CreateQualityCheckForm({ onCreated, projectId }: { onCreated?: (check: ProjectQualityCheckSnapshot) => void; projectId: string }) {
  const router = useRouter();
  const refresh = useRefreshSessionResource();
  const { draft, setDraft, clearDraft } = useSessionDraft(`quality-check:${projectId}`);
  const ref = useRef<HTMLFormElement>(null); const restored = useRef(false); const submitting = useRef(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  useLayoutEffect(() => {
    if (restored.current || !draft || !ref.current) return;
    restored.current = true;
    for (const [name, value] of Object.entries(draft.fields)) {
      const input = ref.current.elements.namedItem(name);
      if (input instanceof HTMLInputElement) input.value = value;
    }
  }, [draft]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || draft?.pending || draft?.completed) return;
    submitting.current = true;
    const form = event.currentTarget; const data = new FormData(form);
    const requestId = draft?.requestId ?? crypto.randomUUID();
    const fields = Object.fromEntries([...data].map(([name, value]) => [name, String(value)]));
    data.set("requestId", requestId); setDraft({ requestId, fields, pending: true, error: null }); setMessage("");
    setSaving(true);
    void (async () => {
      try {
        const result = await createProjectQualityCheckAction(data);
        if (!result.ok) { setDraft({ requestId, fields, pending: false, error: result.error ?? "Pemeriksaan belum tersimpan." }); return; }
        void refresh("/api/projects");
        if (form.isConnected) { if (result.qualityCheck) onCreated?.(result.qualityCheck); clearDraft(); form.reset(); setMessage("Pemeriksaan tersimpan."); router.refresh(); }
        else setDraft({ requestId, fields, pending: false, error: null, completed: true });
      } catch { setDraft({ requestId, fields, pending: false, error: "Pemeriksaan belum dapat dipastikan tersimpan. Coba lagi tanpa mengubah isian." }); }
      finally { submitting.current = false; setSaving(false); }
    })();
  }
  const isPending = saving || Boolean(draft?.pending);
  return <div><form ref={ref} className="inline-form" onSubmit={submit} onChange={event => {
    if (draft?.pending || draft?.completed) return;
    const fields = Object.fromEntries([...new FormData(event.currentTarget)].map(([name, value]) => [name, String(value)]));
    setDraft({ requestId: draft?.requestId ?? crypto.randomUUID(), fields, pending: false, error: draft?.error ?? null });
  }}>
    <input name="projectId" type="hidden" value={projectId} />
    <input aria-label="Nama pemeriksaan kualitas" className="input" name="title" placeholder="Contoh: cek kelim dan kancing" required disabled={isPending || Boolean(draft?.completed)} />
    <input aria-label="Catatan pemeriksaan" className="input" name="notes" placeholder="Catatan, jika ada" disabled={isPending || Boolean(draft?.completed)} />
    {draft?.completed ? <button className="button-secondary" type="button" onClick={() => { ref.current?.reset(); restored.current = false; clearDraft(); }}>Tambah pemeriksaan lain</button> : <button className="button-secondary" disabled={isPending} type="submit">{isPending ? "Menyimpan…" : "Tambah pemeriksaan"}</button>}
  </form>
  {draft?.error ? <p role="alert" className="muted">{draft.error}</p> : null}
  {draft?.completed ? <p role="status" className="muted">Pemeriksaan tersimpan saat Anda berpindah halaman.</p> : null}
  {message ? <p role="status" className="muted">{message}</p> : null}
  </div>;
}
