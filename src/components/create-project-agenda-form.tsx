"use client";

import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { CalendarEvent, CalendarSaveResult } from "@/domain/calendar";
import { useRefreshSessionResource, useSessionDraft } from "@/components/session-resource-provider";
import { captureProjectAgendaDraft } from "@/lib/project-agenda-draft";

export function CreateProjectAgendaForm({ onCreated, projectId, children }: { onCreated?: (event: CalendarEvent) => void; projectId: string; children: ReactNode }) {
  const router = useRouter();
  const refresh = useRefreshSessionResource();
  const { draft, setDraft, clearDraft } = useSessionDraft(`project-agenda:${projectId}`);
  const formRef = useRef<HTMLFormElement>(null);
  const restored = useRef(false);
  const submitting = useRef(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  useLayoutEffect(() => {
    if (restored.current || !draft || !formRef.current) return;
    restored.current = true;
    for (const [name, value] of Object.entries(draft.fields)) {
      const element = formRef.current.elements.namedItem(name);
      if (element instanceof HTMLInputElement && element.type === "checkbox") element.checked = value === "on";
      else if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) element.value = value;
    }
  }, [draft]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || draft?.pending) return;
    submitting.current = true;
    const form = event.currentTarget;
    const data = new FormData(form);
    const requestId = draft?.requestId ?? crypto.randomUUID();
    const fields = Object.fromEntries([...data].map(([name, value]) => [name, String(value)]));
    data.set("kind", "agenda");
    data.set("requestId", requestId);
    setDraft({ requestId, fields, pending: true, error: null });
    setMessage(null);
    setSaving(true);
    void (async () => {
      try {
        const response = await fetch("/api/calendar", { method: "POST", body: data });
        const result: CalendarSaveResult = await response.json();
        if (!response.ok || result.error) {
          const error = result.error ?? "Agenda belum tersimpan.";
          setDraft({ requestId, fields, pending: false, error });
          return;
        }
        if (form.isConnected) {
          const createdAgenda = result.events?.[0];
          if (createdAgenda) onCreated?.(createdAgenda);
          clearDraft();
          form.reset();
          setMessage({ text: "Agenda tersimpan.", error: false });
          router.refresh();
        } else {
          setDraft({ requestId, fields, pending: false, error: null, completed: true });
          if (window.location.pathname === `/projects/${projectId}`) router.refresh();
        }
        void refresh("/api/projects");
      } catch {
        setDraft({ requestId, fields, pending: false, error: "Agenda belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi tanpa mengubah isian." });
      } finally {
        submitting.current = false;
        setSaving(false);
      }
    })();
  }

  const isPending = saving || Boolean(draft?.pending);
  const error = draft?.error;
  return <form ref={formRef} className="form-stack" onSubmit={submit} onChange={(event) => {
    if (draft?.pending || draft?.completed) return;
    setDraft(captureProjectAgendaDraft(draft, new FormData(event.currentTarget), () => crypto.randomUUID()));
  }}>
    <input name="projectId" type="hidden" value={projectId} />
    <div inert={isPending || Boolean(draft?.completed)} style={{ display: "contents" }}>{children}</div>
    {error ? <p className="muted" role="alert">{error}</p> : null}
    {draft?.completed ? <p className="muted" role="status">Agenda tersimpan saat Anda berpindah halaman.</p> : null}
    {message ? <p className="muted" role={message.error ? "alert" : "status"}>{message.text}</p> : null}
    <div className="form-actions">{draft?.completed ? <button className="button-secondary" type="button" onClick={() => { formRef.current?.reset(); restored.current = false; clearDraft(); }}>Buat agenda lain</button> : <button className="button" disabled={isPending} type="submit">{isPending ? "Menyimpan…" : "Simpan Agenda"}</button>}</div>
  </form>;
}
