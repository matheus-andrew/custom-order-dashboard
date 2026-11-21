"use client";

import { useMemo, useState } from "react";
import { timelineEntryTypeLabels, timelineEntryTypes, type TimelineEntryStatus, type TimelineEntryType } from "@/domain/atelier-workflow";
import type { CalendarEvent } from "@/domain/calendar";
import { CreateProjectAgendaForm } from "@/components/create-project-agenda-form";
import { PicSelect } from "@/components/pic-select";
import { VersionedAgendaStatusForm } from "@/components/versioned-agenda-status-form";

export type ProjectAgendaEntry = {
  assigned_role: string | null;
  completed_at: string | null;
  entry_type: TimelineEntryType;
  id: string;
  is_tentative: boolean;
  notes: string | null;
  scheduled_at: string | null;
  scheduled_time: string | null;
  status: TimelineEntryStatus;
  timezone: string;
  title: string | null;
  updated_at: string;
};

export function ProjectAgendaSection({ initialEntries, projectId, roles }: { initialEntries: ProjectAgendaEntry[]; projectId: string; roles: string[] }) {
  const [createdEntries, setCreatedEntries] = useState<ProjectAgendaEntry[]>([]);
  const entries = useMemo(() => {
    const initialIds = new Set(initialEntries.map((entry) => entry.id));
    const preserved = createdEntries.filter((entry) => !initialIds.has(entry.id));
    return [...initialEntries, ...preserved].sort((a, b) => (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? ""));
  }, [createdEntries, initialEntries]);

  function addCreatedAgenda(event: CalendarEvent) {
    if (!event.agendaStatus || !event.entryType || !event.timezone || !event.updatedAt) return;
    const entry: ProjectAgendaEntry = {
      assigned_role: event.role,
      completed_at: null,
      entry_type: event.entryType,
      id: event.id,
      is_tentative: event.tentative,
      notes: event.notes ?? null,
      scheduled_at: event.date,
      scheduled_time: event.time,
      status: event.agendaStatus,
      timezone: event.timezone,
      title: event.title,
      updated_at: event.updatedAt,
    };
    setCreatedEntries((current) => current.some((item) => item.id === entry.id) || initialEntries.some((item) => item.id === entry.id)
      ? current
      : [...current, entry]);
  }

  return <section className="content-grid">
    <article className="card">
      <div className="section-heading">
        <h2>Fitting dan revisi</h2>
        <span className="status status-info">{entries.length} agenda</span>
      </div>
      {entries.length > 0 ? (
        <div className="list">
          {entries.map((entry) => (
            <div className="row" key={entry.id}>
              <div>
                <strong>{entry.title || timelineEntryTypeLabels[entry.entry_type]}</strong>
                <p className="muted">
                  {entry.scheduled_at
                    ? new Date(entry.scheduled_at + "T00:00:00").toLocaleDateString("id-ID") + (entry.scheduled_time ? " · " + entry.scheduled_time.slice(0, 5) + " WIB" : "")
                    : "Tanggal belum diisi"}
                  {entry.assigned_role ? " · " + entry.assigned_role : ""}
                  {entry.is_tentative ? " · Tentatif" : ""}
                  {entry.completed_at ? " - selesai " + new Date(entry.completed_at).toLocaleDateString("id-ID") : ""}
                </p>
                {entry.notes ? <p className="muted">{entry.notes}</p> : null}
              </div>
              <VersionedAgendaStatusForm entryId={entry.id} key={entry.id} projectId={projectId} status={entry.status} updatedAt={entry.updated_at} title={entry.title || timelineEntryTypeLabels[entry.entry_type]} />
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">Belum ada agenda fitting, revisi, approval, atau delivery.</p>
      )}
    </article>

    <article className="card">
      <h2>Tambah agenda</h2>
      <CreateProjectAgendaForm onCreated={addCreatedAgenda} projectId={projectId}>
        <div className="field">
          <label htmlFor="entryType">Tipe agenda</label>
          <select className="select" id="entryType" name="entryType" required>
            {timelineEntryTypes.map((entryType) => <option key={entryType} value={entryType}>{timelineEntryTypeLabels[entryType]}</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="agendaTitle">Judul</label><input className="input" id="agendaTitle" name="title" placeholder="Contoh: fitting pertama" required /></div>
        <div className="field"><label htmlFor="scheduledAt">Tanggal</label><input className="input" id="scheduledAt" name="scheduledAt" required type="date" /></div>
        <div className="field"><label htmlFor="scheduledTime">Jam WIB</label><input className="input" id="scheduledTime" name="scheduledTime" type="time" /></div>
        <div className="field"><label htmlFor="agendaAssignedRole">PIC / peran</label><PicSelect roles={roles} id="agendaAssignedRole" /></div>
        <div className="field"><label htmlFor="timelineNotes">Catatan</label><textarea className="textarea" id="timelineNotes" name="notes" /></div>
        <label className="checkbox-field"><input name="isTentative" type="checkbox" /><span>Tandai sebagai tentative</span></label>
      </CreateProjectAgendaForm>
    </article>
  </section>;
}
