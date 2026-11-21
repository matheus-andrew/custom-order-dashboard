"use client";

import { useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { updateCalendarTaskDetailsAction } from "@/app/(app)/workspace/actions";
import { useRefreshSessionResource } from "@/components/session-resource-provider";

type CurrentTask = {
  title: string;
  atelier_status: string | null;
  work_category: string | null;
  work_subline: string | null;
  assigned_role: string | null;
  start_date: string | null;
  due_date: string | null;
  scheduled_dates: string[];
  notes: string | null;
};

export function VersionedTaskForm({ children, projectId, taskId, updatedAt }: {
  children: ReactNode; projectId: string; taskId: string; updatedAt: string;
}) {
  const router = useRouter();
  const refresh = useRefreshSessionResource();
  const [version, setVersion] = useState(updatedAt);
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState<{ updatedAt?: string; current?: CurrentTask } | null>(null);
  const [pending, startTransition] = useTransition();
  const submitting = useRef(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || conflict) return;
    submitting.current = true;
    const data = new FormData(event.currentTarget);
    setMessage("");
    startTransition(async () => {
      try {
        const result = await updateCalendarTaskDetailsAction(data);
        if (!result.ok) {
          setConflict(result.conflict ? { updatedAt: result.updatedAt, current: result.current } : null);
          setMessage(result.error ?? "Pekerjaan belum tersimpan.");
          return;
        }
        if (result.updatedAt) setVersion(result.updatedAt);
        setMessage("Tersimpan.");
        void refresh("/api/projects");
        router.refresh();
      } catch {
        setMessage("Pekerjaan belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi.");
      } finally { submitting.current = false; }
    });
  }

  const current = conflict?.current;
  return <form className="task-row" onSubmit={submit}>
    <input name="projectId" type="hidden" value={projectId} />
    <input name="taskId" type="hidden" value={taskId} />
    <input name="updatedAt" type="hidden" value={version} />
    <div className="task-row-content">
      <div inert={pending}>{children}</div>
      {message ? <p className="muted" role={conflict ? "alert" : "status"}>{message}</p> : null}
      {current ? <div aria-label="Data pekerjaan terbaru">
        <strong>Data terbaru di server</strong>
        <p className="muted">{current.title} · {current.atelier_status || "—"}</p>
        <p className="muted">Kategori: {current.work_category || "—"} · PIC: {current.assigned_role || "—"}</p>
        <p className="muted">Mulai: {current.start_date || "—"} · Target: {current.due_date || "—"}</p>
        <p className="muted">Tanggal kerja: {current.scheduled_dates.join(", ") || "—"}</p>
        <p className="muted">Detail: {current.work_subline || "—"} · Catatan: {current.notes || "—"}</p>
      </div> : null}
      {conflict?.updatedAt ? <button className="button-secondary compact-button" type="button" onClick={() => {
        setVersion(conflict.updatedAt!);
        setConflict(null);
        setMessage("Data terbaru ditampilkan. Periksa isian Anda sebelum menyimpan kembali.");
        router.refresh();
      }}>Muat data terbaru</button> : null}
    </div>
    <button className="button-secondary compact-button" disabled={pending || Boolean(conflict)} type="submit">{pending ? "Menyimpan…" : "Simpan pekerjaan"}</button>
  </form>;
}
