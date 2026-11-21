"use client";

import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { updateCalendarTaskDetailsAction } from "@/app/(app)/workspace/actions";
import { useRefreshSessionResource, useSessionDraft } from "@/components/session-resource-provider";

type CurrentTask = {
  title: string;
  updated_at: string;
  atelier_status: string | null;
  work_category: string | null;
  work_subline: string | null;
  assigned_role: string | null;
  start_date: string | null;
  due_date: string | null;
  scheduled_dates: string[];
  notes: string | null;
};

type TaskDraftData = { current?: CurrentTask; missing?: boolean };

function setField(form: HTMLFormElement, name: string, value: string) {
  const control = form.elements.namedItem(name);
  if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement || control instanceof HTMLSelectElement) {
    if (control instanceof HTMLSelectElement && value && ![...control.options].some((option) => option.value === value)) {
      const option = new Option(
        name === "assignedRole" ? `${value} (peran tersimpan, tidak ada di daftar PIC saat ini)` : value,
        value,
      );
      option.dataset.sessionDraftOption = "true";
      control.add(option);
    }
    control.value = value;
  }
}

export function VersionedTaskForm({ children, projectId, taskId, updatedAt }: {
  children: ReactNode; projectId: string; taskId: string; updatedAt: string;
}) {
  const router = useRouter();
  const refresh = useRefreshSessionResource();
  const { draft, setDraft, clearDraft } = useSessionDraft<TaskDraftData>(`project-task:${taskId}`);
  const formRef = useRef<HTMLFormElement>(null);
  const restored = useRef(false);
  const [version, setVersion] = useState(draft?.fields.updatedAt ?? updatedAt);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);

  useLayoutEffect(() => {
    if (restored.current || !draft || !formRef.current) return;
    restored.current = true;
    setVersion(draft.fields.updatedAt || updatedAt);
    for (const [name, value] of Object.entries(draft.fields)) {
      if (name === "projectId" || name === "taskId" || name === "updatedAt") continue;
      setField(formRef.current, name, value);
    }
  }, [draft, updatedAt]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || draft?.data?.current || draft?.completed) return;
    submitting.current = true;
    const form = event.currentTarget;
    const data = new FormData(form);
    data.set("updatedAt", version);
    const requestId = draft?.requestId ?? crypto.randomUUID();
    const fields = Object.fromEntries([...data].map(([name, value]) => [name, String(value)]));
    setDraft({ requestId, fields, pending: true, error: null });
    setSaving(true);
    void (async () => {
      try {
        const result = await updateCalendarTaskDetailsAction(data);
        if (!result.ok) {
          setDraft({
            requestId,
            fields,
            pending: false,
            error: result.error ?? "Pekerjaan belum tersimpan.",
            data: result.conflict ? result.current ? { current: result.current } : { missing: true } : undefined,
          });
          return;
        }
        const savedFields = { ...fields, updatedAt: result.updatedAt ?? version };
        void refresh("/api/projects");
        if (form.isConnected) {
          if (result.updatedAt) setVersion(result.updatedAt);
          clearDraft();
          router.refresh();
        } else {
          setDraft({ requestId, fields: savedFields, pending: false, error: null, completed: true });
        }
      } catch {
        setDraft({ requestId, fields, pending: false, error: "Pekerjaan belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi." });
      } finally {
        submitting.current = false;
        setSaving(false);
      }
    })();
  }

  function loadLatest() {
    if (!draft?.data?.current) return;
    setVersion(draft.data.current.updated_at);
    setDraft({
      requestId: draft.requestId,
      fields: { ...draft.fields, updatedAt: draft.data.current.updated_at },
      pending: false,
      error: "Data terbaru dimuat. Isian Anda tetap tersimpan; tinjau sebelum menyimpan kembali.",
    });
    router.refresh();
  }

  function reloadChecklist() {
    const form = formRef.current;
    if (form) {
      form.querySelectorAll("option[data-session-draft-option]").forEach((option) => option.remove());
      form.reset();
    }
    setVersion(updatedAt);
    restored.current = false;
    clearDraft();
    router.refresh();
  }

  const pending = saving || Boolean(draft?.pending);
  const current = draft?.data?.current;
  const missing = Boolean(draft?.data?.missing);
  const locked = pending || Boolean(current) || missing || Boolean(draft?.completed);
  return <form ref={formRef} className="task-row" onSubmit={submit} onChange={event => {
    if (locked) return;
    const fields = Object.fromEntries([...new FormData(event.currentTarget)].map(([name, value]) => [name, String(value)]));
    fields.projectId = projectId;
    fields.taskId = taskId;
    fields.updatedAt = version;
    setDraft({ requestId: draft?.requestId ?? crypto.randomUUID(), fields, pending: false, error: null });
  }}>
    <input name="projectId" type="hidden" value={projectId} />
    <input name="taskId" type="hidden" value={taskId} />
    <input name="updatedAt" type="hidden" value={version} />
    <div className="task-row-content">
      <div inert={locked} style={{ display: "contents" }}>{children}</div>
      {draft?.error ? <p className="muted" role={current ? "alert" : "status"}>{draft.error}</p> : null}
      {current ? <div aria-label="Data pekerjaan terbaru">
        <strong>Data terbaru di server</strong>
        <p className="muted">{current.title} · {current.atelier_status || "—"}</p>
        <p className="muted">Kategori: {current.work_category || "—"} · PIC: {current.assigned_role || "—"}</p>
        <p className="muted">Mulai: {current.start_date || "—"} · Target: {current.due_date || "—"}</p>
        <p className="muted">Tanggal kerja: {current.scheduled_dates.join(", ") || "—"}</p>
        <p className="muted">Detail: {current.work_subline || "—"} · Catatan: {current.notes || "—"}</p>
      </div> : null}
      {current ? <button className="button-secondary compact-button" type="button" onClick={loadLatest}>Muat data terbaru</button> : null}
      {missing ? <p className="muted" role="alert">Pekerjaan tidak lagi tersedia di checklist proyek ini.</p> : null}
      {draft?.completed ? <p className="muted" role="status">Task tersimpan saat Anda berpindah halaman. Muat task terbaru sebelum mengedit lagi.</p> : null}
    </div>
    {draft?.completed
      ? <button className="button-secondary compact-button" type="button" onClick={reloadChecklist}>Muat task terbaru</button>
      : missing
        ? <button className="button-secondary compact-button" type="button" onClick={reloadChecklist}>Muat checklist terbaru</button>
      : <button className="button-secondary compact-button" disabled={locked} type="submit">{pending ? "Menyimpan…" : "Simpan pekerjaan"}</button>}
  </form>;
}
