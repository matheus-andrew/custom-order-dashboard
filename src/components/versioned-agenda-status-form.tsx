"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { updateTimelineEntryStatusAction } from "@/app/(app)/atelier/actions";
import { timelineEntryStatusLabels, timelineEntryStatuses, type TimelineEntryStatus } from "@/domain/atelier-workflow";
import { useRefreshSessionResource } from "@/components/session-resource-provider";

type CurrentAgenda = { title: string | null; status: string; scheduled_at: string | null; scheduled_time: string | null; assigned_role: string | null; notes: string | null };

export function VersionedAgendaStatusForm({ entryId, projectId, status, updatedAt, title }: {
  entryId: string; projectId: string; status: TimelineEntryStatus; updatedAt: string; title: string;
}) {
  const router = useRouter();
  const refresh = useRefreshSessionResource();
  const [version, setVersion] = useState(updatedAt);
  const [value, setValue] = useState(status);
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState<{ updatedAt?: string; current?: CurrentAgenda } | null>(null);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || conflict) return;
    submitting.current = true;
    const data = new FormData(event.currentTarget);
    setMessage("");
    setSaving(true);
    void (async () => {
      try {
        const result = await updateTimelineEntryStatusAction(data);
        if (!result.ok) {
          setConflict(result.conflict ? { updatedAt: result.updatedAt, current: result.current } : null);
          setMessage(result.error ?? "Agenda belum tersimpan.");
          return;
        }
        if (result.updatedAt) setVersion(result.updatedAt);
        setMessage("Tersimpan.");
        void refresh("/api/projects");
        router.refresh();
      } catch {
        setMessage("Agenda belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi.");
      } finally {
        submitting.current = false;
        setSaving(false);
      }
    })();
  }

  const pending = saving;
  const current = conflict?.current;
  return <form className="inline-form" onSubmit={submit}>
    <input name="projectId" type="hidden" value={projectId} />
    <input name="entryId" type="hidden" value={entryId} />
    <input name="updatedAt" type="hidden" value={version} />
    <select aria-label={`Status agenda ${title}`} className="select compact-select" disabled={pending} name="status" value={value} onChange={(event) => setValue(event.target.value as TimelineEntryStatus)}>
      {timelineEntryStatuses.map((item) => <option key={item} value={item}>{timelineEntryStatusLabels[item]}</option>)}
    </select>
    <button className="button-secondary compact-button" disabled={pending || Boolean(conflict)} type="submit">{pending ? "Menyimpan…" : "Update"}</button>
    {message ? <p className="muted" role={conflict ? "alert" : "status"}>{message}</p> : null}
    {current ? <div aria-label="Data agenda terbaru">
      <strong>Data terbaru di server</strong>
      <p className="muted">{current.title || title} · {timelineEntryStatuses.some((item) => item === current.status) ? timelineEntryStatusLabels[current.status as TimelineEntryStatus] : current.status}</p>
      <p className="muted">Tanggal: {current.scheduled_at || "—"} · Jam: {current.scheduled_time?.slice(0, 5) || "—"} · PIC: {current.assigned_role || "—"}</p>
      <p className="muted">Catatan: {current.notes || "—"}</p>
    </div> : null}
    {conflict?.updatedAt ? <button className="button-secondary compact-button" type="button" onClick={() => {
      setVersion(conflict.updatedAt!);
      setConflict(null);
      setMessage("Data terbaru ditampilkan. Periksa pilihan Anda sebelum menyimpan kembali.");
      router.refresh();
    }}>Muat data terbaru</button> : null}
  </form>;
}
