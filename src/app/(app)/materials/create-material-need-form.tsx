"use client";

import { useLayoutEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createMaterialNeedAction } from "@/app/(app)/workspace/actions";
import { useRefreshSessionResource, useSessionDraft } from "@/components/session-resource-provider";
import { materialNeedStatusLabels, materialNeedStatuses } from "@/domain/atelier-production";

export function CreateMaterialNeedForm({ projects }: { projects: { id: string; name: string }[] }) {
  const router = useRouter();
  const refresh = useRefreshSessionResource();
  const { draft, setDraft, clearDraft } = useSessionDraft("material-need:create");
  const formRef = useRef<HTMLFormElement>(null);
  const restored = useRef(false);
  const submitting = useRef(false);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  useLayoutEffect(() => {
    if (restored.current || !draft || !formRef.current) return;
    restored.current = true;
    for (const [name, value] of Object.entries(draft.fields)) {
      const element = formRef.current.elements.namedItem(name);
      if (element instanceof HTMLInputElement || element instanceof HTMLSelectElement) element.value = value;
    }
  }, [draft]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || draft?.pending || draft?.completed) return;
    submitting.current = true;
    const form = event.currentTarget;
    const data = new FormData(form);
    const requestId = draft?.requestId ?? crypto.randomUUID();
    const fields = Object.fromEntries([...data].map(([name, value]) => [name, String(value)]));
    data.set("requestId", requestId);
    setDraft({ requestId, fields, pending: true, error: null });
    setMessage("");
    startTransition(async () => {
      try {
        const result = await createMaterialNeedAction(data);
        if (!result.ok) {
          setDraft({ requestId, fields, pending: false, error: result.error ?? "Kebutuhan bahan belum tersimpan." });
          return;
        }
        if (form.isConnected) {
          clearDraft();
          form.reset();
          setMessage("Kebutuhan bahan tersimpan.");
          router.refresh();
        } else {
          setDraft({ requestId, fields, pending: false, error: null, completed: true });
        }
        void refresh("/api/materials");
      } catch {
        setDraft({ requestId, fields, pending: false, error: "Penyimpanan belum dapat dipastikan. Periksa koneksi dan coba lagi tanpa mengubah isian." });
      } finally { submitting.current = false; }
    });
  }

  const isPending = pending || Boolean(draft?.pending);
  return <form ref={formRef} className="form-grid" onSubmit={submit} onChange={(event) => {
    if (!draft || draft.pending || draft.completed) return;
    const fields = Object.fromEntries([...new FormData(event.currentTarget)].map(([name, value]) => [name, String(value)]));
    setDraft({ ...draft, fields });
  }}>
    <fieldset disabled={isPending || Boolean(draft?.completed)} className="field-full form-grid" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      <label className="field field-full"><span>Proyek</span><select className="input" name="projectId" required>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
      <label className="field"><span>Bahan yang dibutuhkan</span><input className="input" name="name" placeholder="Contoh: lace ivory" required /></label>
      <label className="field"><span>Jumlah</span><input className="input" name="quantity" type="number" min="0.001" step="0.001" /></label>
      <label className="field"><span>Satuan</span><input className="input" name="unit" placeholder="meter, pcs" /></label>
      <label className="field"><span>Target tersedia</span><input className="input" name="targetDate" type="date" /></label>
      <label className="field"><span>Status</span><select className="input" defaultValue="planned" name="status">{materialNeedStatuses.map((status) => <option key={status} value={status}>{materialNeedStatusLabels[status]}</option>)}</select></label>
      <label className="field field-full"><span>Catatan</span><input className="input" name="notes" /></label>
    </fieldset>
    {draft?.error ? <p className="field-full" role="alert">{draft.error}</p> : null}
    {draft?.completed ? <p className="field-full" role="status">Kebutuhan bahan tersimpan saat Anda berpindah halaman.</p> : null}
    {message ? <p className="field-full" role="status">{message}</p> : null}
    {draft?.completed ? <button className="button-secondary field-full" type="button" onClick={() => { formRef.current?.reset(); restored.current = false; clearDraft(); }}>Tambah kebutuhan lain</button> : <button className="button field-full" disabled={isPending} type="submit">{isPending ? "Menyimpan…" : "Simpan kebutuhan"}</button>}
  </form>;
}
