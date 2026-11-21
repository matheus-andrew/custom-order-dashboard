"use client";

import { useLayoutEffect, useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createMeasurementSetAction } from "@/app/(app)/atelier/actions";
import { useRefreshSessionResource, useSessionDraft } from "@/components/session-resource-provider";
import { PendingSubmitButton } from "@/components/pending-submit-button";
import AppLink from "@/components/app-link";
import { defaultMeasurementFields } from "@/domain/measurements";

type MeasurementHistoryItem = {
  createdAt: string;
  id: string;
  measuredAt: string;
  measurements: Record<string, string>;
  notes: string | null;
  projectName: string | null;
  title: string;
};

type MeasurementProfileEditorProps = {
  clientId: string;
  clientName: string;
  history: MeasurementHistoryItem[];
};

function formatDateTime(date: string) {
  return new Date(date).toLocaleString("id-ID", {
    day: "2-digit", hour: "2-digit", minute: "2-digit", month: "short", year: "numeric",
  });
}

export function MeasurementProfileEditor({ clientId, clientName, history }: MeasurementProfileEditorProps) {
  const latest = history[0];
  const router = useRouter();
  const refreshResource = useRefreshSessionResource();
  const { draft, setDraft, clearDraft } = useSessionDraft(`measurement:create:${clientId}`);
  const formRef = useRef<HTMLFormElement>(null);
  const restored = useRef(false);
  const submitting = useRef(false);
  const [isEditing, setIsEditing] = useState(!latest || Boolean(draft));
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const measuredAt = useMemo(() => new Date().toISOString().slice(0, 10), []);

  useLayoutEffect(() => {
    if (restored.current || !draft || !formRef.current) return;
    restored.current = true;
    for (const [name, value] of Object.entries(draft.fields)) {
      if (name === "requestId") continue;
      const input = formRef.current.elements.namedItem(name);
      if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) input.value = value;
    }
  }, [draft]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || draft?.pending || draft?.uncertain || draft?.duplicate || draft?.completed) return;
    submitting.current = true;
    const form = event.currentTarget;
    const data = new FormData(form);
    const requestId = draft?.requestId ?? crypto.randomUUID();
    const fields = Object.fromEntries([...data].map(([name, value]) => [name, String(value)]));
    data.set("requestId", requestId);
    fields.requestId = requestId;
    setDraft({ requestId, fields, pending: true, error: null });
    startTransition(async () => {
      try {
        const result = await createMeasurementSetAction(data);
        if (!result.ok) {
          setDraft({ requestId, fields, pending: false, error: result.error, uncertain: "uncertain" in result ? result.uncertain : false, duplicate: "duplicate" in result ? result.duplicate : false });
          return;
        }
        void refreshResource("/api/clients");
        if (form.isConnected) {
          clearDraft();
          setIsEditing(false);
          router.refresh();
        } else {
          setDraft({ requestId, fields, pending: false, error: null, completed: true });
        }
      } catch {
        setDraft({ requestId, fields, pending: false, error: "Status penyimpanan belum dapat dipastikan. Coba simpan ulang dengan isian yang sama.", uncertain: true });
      } finally { submitting.current = false; }
    });
  }

  const isPending = pending || Boolean(draft?.pending);
  const locked = isPending || Boolean(draft?.uncertain) || Boolean(draft?.duplicate) || Boolean(draft?.completed);

  return (
    <section className="card measurement-profile-card">
      <div className="section-heading">
        <div>
          <p className="page-kicker">Ukuran klien</p>
          <h2>Profil ukuran saat ini</h2>
          {latest ? <p className="muted">Terakhir disimpan {formatDateTime(latest.createdAt)}{latest.projectName ? ` / ${latest.projectName}` : ""}</p> : <p className="muted">Belum ada ukuran tersimpan.</p>}
        </div>
        <div className="button-row">
          <button className="button-secondary compact-button" onClick={() => setIsHistoryOpen(true)} type="button">Riwayat</button>
          {latest && !isEditing ? <button className="button compact-button" onClick={() => setIsEditing(true)} type="button">Edit</button> : null}
        </div>
      </div>

      <form ref={formRef} className="form-stack" onSubmit={submit} onChange={event => {
        if (locked) return;
        const fields = Object.fromEntries([...new FormData(event.currentTarget)].map(([name, value]) => [name, String(value)]));
        const requestId = crypto.randomUUID();
        fields.requestId = requestId;
        setDraft({ requestId, fields, pending: false, error: null });
      }}>
        <input name="requestId" type="hidden" value={draft?.requestId ?? ""} readOnly />
        <input name="clientId" type="hidden" value={clientId} readOnly />
        <input name="returnTo" type="hidden" value={`/clients/${clientId}`} readOnly />
        <input name="title" type="hidden" value={latest ? `Update ukuran ${clientName}` : `Ukuran ${clientName}`} readOnly />
        <input name="measuredAt" type="hidden" value={draft?.fields.measuredAt ?? measuredAt} readOnly />

        <div className="measurement-grid measurement-profile-grid" inert={locked || !isEditing}>
          {defaultMeasurementFields.map((field) => (
            <div className="field measurement-profile-field" key={field.key}>
              <label htmlFor={`current-${field.key}`}>{field.label}</label>
              <input className="input" defaultValue={latest?.measurements[field.key] ?? ""} disabled={!isEditing || locked} id={`current-${field.key}`} name={field.key} placeholder="-" />
            </div>
          ))}
        </div>
        <div className="field" inert={locked || !isEditing}>
          <label htmlFor="measurementNotes">Catatan ukuran</label>
          <textarea className="textarea" defaultValue={latest?.notes ?? ""} disabled={!isEditing || locked} id="measurementNotes" name="notes" placeholder="-" />
        </div>
        {draft?.error ? <p className="status status-warning" role="alert">{draft.error}</p> : null}
        {draft?.completed ? <p className="status status-info" role="status">Ukuran tersimpan saat Anda berpindah halaman. <AppLink href={`/clients/${clientId}`}>Muat profil terbaru</AppLink></p> : null}
        {isEditing ? <div className="form-actions measurement-profile-actions">
          {latest ? <button className="button-secondary" onClick={() => { clearDraft(); formRef.current?.reset(); setIsEditing(false); }} type="button">Batal</button> : null}
          {draft?.duplicate ? <button className="button-secondary" onClick={() => { clearDraft(); router.refresh(); }} type="button">Muat riwayat terbaru</button>
            : draft?.uncertain ? <button className="button" disabled={isPending} onClick={() => formRef.current?.requestSubmit()} type="button">{isPending ? "Menyimpan…" : "Coba simpan ulang"}</button>
            : draft?.completed ? <button className="button-secondary" onClick={() => { clearDraft(); router.refresh(); }} type="button">Muat profil terbaru</button>
            : <PendingSubmitButton className="button" pendingLabel="Menyimpan…">Simpan Ukuran</PendingSubmitButton>}
        </div> : null}
      </form>

      {isHistoryOpen ? (
        <div className="modal-backdrop" role="presentation">
          <div aria-labelledby="measurement-history-title" aria-modal="true" className="modal-panel" role="dialog">
            <div className="section-heading">
              <div><p className="page-kicker">Riwayat ukuran</p><h2 id="measurement-history-title">Perubahan ukuran</h2></div>
              <button className="button-secondary compact-button" onClick={() => setIsHistoryOpen(false)} type="button">Tutup</button>
            </div>
            {history.length > 0 ? <div className="history-list">
              {history.map((item) => (
                <article className="history-item" key={item.id}>
                  <div className="section-heading"><div><strong>{item.title}</strong><p className="muted">Disimpan {formatDateTime(item.createdAt)}{item.projectName ? ` / ${item.projectName}` : ""}</p></div></div>
                  <div className="measurement-history-grid">
                    {defaultMeasurementFields.map((field) => <div className="history-measurement" key={field.key}><span>{field.label}</span><strong>{item.measurements[field.key] || "-"}</strong></div>)}
                  </div>
                  {item.notes ? <p className="muted">{item.notes}</p> : null}
                </article>
              ))}
            </div> : <p className="muted">Belum ada riwayat ukuran.</p>}
          </div>
        </div>
      ) : null}
    </section>
  );
}
