"use client";

import Link from "@/components/app-link";
import { PicSelect } from "@/components/pic-select";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent, MouseEvent } from "react";
import { calendarLocation, calendarMonthTitle } from "@/domain/calendar";
import { picColorForRole, picColors } from "@/domain/pic-colors";
import type { CalendarEvent, CalendarFilters, CalendarLocation, CalendarMonth, CalendarSaveResult, CalendarScheduleKind } from "@/domain/calendar";
import {
  atelierTaskStatuses,
  formatCalendarDate,
  monthGridDays,
  shiftMonth,
} from "@/domain/atelier-production";
import {
  projectTaskStatusLabels,
  timelineEntryTypes,
  timelineEntryTypeLabels,
} from "@/domain/atelier-workflow";

type CalendarInteractionsProps = {
  initialLocation: CalendarLocation;
  initialMonth: CalendarMonth;
  statuses: readonly string[];
  today: string;
};

type ScheduleDraft = {
  id: string;
  kind: CalendarScheduleKind;
  fields: Record<string, string>;
  event: CalendarEvent;
  error?: string;
};

function mergeEvents(events: CalendarEvent[], added: CalendarEvent[]) {
  const merged = new Map(events.map((event) => [event.id, event]));
  for (const event of added) merged.set(event.id, event);
  return [...merged.values()];
}

const weekdays = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function monthHref(
  month: string,
  filters: CalendarFilters,
  selectedDate: string,
) {
  const params = new URLSearchParams({ month });
  if (filters.project) params.set("project", filters.project);
  if (filters.role) params.set("role", filters.role);
  if (filters.status) params.set("status", filters.status);
  if (selectedDate.startsWith(`${month}-`)) {
    params.set("selected", selectedDate);
  }
  return `/calendar?${params.toString()}`;
}

function eventStatusLabel(status: string) {
  return status === "done" ? projectTaskStatusLabels.done : status;
}

export function CalendarInteractions({
  initialLocation,
  initialMonth,
  statuses,
  today,
}: CalendarInteractionsProps) {
  const [location, setLocation] = useState(initialLocation);
  const [snapshots, setSnapshots] = useState<Record<string, CalendarMonth>>({ [initialMonth.month]: initialMonth });
  const [readStatus, setReadStatus] = useState<Record<string, "pending" | "error" | undefined>>({});
  const requests = useRef(new Set<string>());
  const saveRequests = useRef(new Set<string>());
  const confirmedWrites = useRef<CalendarEvent[][]>([]);
  const confirmedNotes = useRef(new Map<string, NonNullable<CalendarMonth["notes"]>>());
  const notesRequests = useRef(new Set<string>());
  const [notesStatus, setNotesStatus] = useState<Record<string, { pending?: boolean; error?: string; saved?: boolean; current?: NonNullable<CalendarMonth["notes"]> | null }>>({});
  const notesForm = useRef<HTMLFormElement>(null);
  const [pendingDrafts, setPendingDrafts] = useState<ScheduleDraft[]>([]);
  const [failedDrafts, setFailedDrafts] = useState<ScheduleDraft[]>([]);
  const [restoredDraft, setRestoredDraft] = useState<ScheduleDraft | null>(null);
  const [draftId, setDraftId] = useState("");
  const lastMonth = useRef(initialMonth.month);
  const { month, error } = location;
  const filters = location;
  const monthTitle = calendarMonthTitle(month);
  const snapshot = snapshots[month];
  const { projects, roleOptions } = snapshot ?? initialMonth;
  const roleColors = picColors([...roleOptions, ...pendingDrafts.flatMap(({ event }) => event.role ? [event.role] : [])]);
  function picColor(role: string | null): CSSProperties | undefined {
    const color = picColorForRole(roleColors, role);
    return color ? { "--calendar-pic-accent": color } as CSSProperties : undefined;
  }
  const [createDate, setCreateDate] = useState<string | null>(null);
  const [createMode, setCreateMode] = useState<"task" | "agenda">("task");
  const [taskDueDate, setTaskDueDate] = useState(today);
  const [agendaDate, setAgendaDate] = useState(today);

  const refreshMonth = useCallback(async (targetMonth: string) => {
    if (requests.current.has(targetMonth)) return;
    requests.current.add(targetMonth);
    const revision = confirmedWrites.current.length;
    const previousNotes = confirmedNotes.current.get(targetMonth);
    setReadStatus((status) => ({ ...status, [targetMonth]: "pending" }));
    try {
      const response = await fetch(`/api/calendar?month=${encodeURIComponent(targetMonth)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Calendar read failed");
      const data: CalendarMonth = await response.json();
      const newerEvents = confirmedWrites.current.slice(revision).flat()
        .filter((event) => event.date.startsWith(`${targetMonth}-`));
      data.events = mergeEvents(data.events, newerEvents);
      const newerNotes = confirmedNotes.current.get(targetMonth);
      if (newerNotes && newerNotes !== previousNotes) data.notes = newerNotes;
      setSnapshots((current) => ({ ...current, [targetMonth]: data }));
      setReadStatus((status) => ({ ...status, [targetMonth]: undefined }));
    } catch {
      setReadStatus((status) => ({ ...status, [targetMonth]: "error" }));
    } finally {
      requests.current.delete(targetMonth);
    }
  }, []);

  useEffect(() => {
    function restoreLocation() {
      if (window.location.pathname !== "/calendar") return;
      setCreateDate(null);
      setLocation(calendarLocation(new URLSearchParams(window.location.search), today));
    }

    window.addEventListener("popstate", restoreLocation);
    return () => window.removeEventListener("popstate", restoreLocation);
  }, [today]);

  useEffect(() => {
    if (lastMonth.current === month) return;
    lastMonth.current = month;
    void refreshMonth(month);
  }, [month, refreshMonth]);
  const days = monthGridDays(month);
  const previousMonth = shiftMonth(month, -1);
  const nextMonth = shiftMonth(month, 1);
  const pendingEventIds = new Set(pendingDrafts.map((draft) => draft.event.id));
  const visibleEvents = mergeEvents(snapshot?.events ?? [], pendingDrafts.map((draft) => draft.event)).filter((event) =>
    event.date.startsWith(`${month}-`) &&
    (!filters.project || event.projectId === filters.project) &&
    (!filters.role || event.role === filters.role) &&
    (!filters.status || event.status === filters.status),
  );
  const selectedDate = location.selected ?? (today.startsWith(`${month}-`) ? today : visibleEvents[0]?.date ?? `${month}-01`);
  const selectedEvents = visibleEvents
    .filter((event) => event.date === selectedDate)
    .sort((a, b) => (a.time ?? "").localeCompare(b.time ?? "") || a.title.localeCompare(b.title));
  const eventsByDate = new Map<string, CalendarEvent[]>();
  for (const event of visibleEvents) {
    const dayEvents = eventsByDate.get(event.date) ?? [];
    eventsByDate.set(event.date, pendingEventIds.has(event.id) ? [event, ...dayEvents] : [...dayEvents, event]);
  }

  function setSelectedDate(date: string) {
    setLocation((current) => ({ ...current, selected: date }));
  }

  function navigate(href: string) {
    if (href === window.location.pathname + window.location.search) return;
    const url = new URL(href, window.location.origin);
    window.history.pushState(null, "", href);
    setLocation(calendarLocation(url.searchParams, today));
  }

  function navigateMonth(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    navigate(event.currentTarget.pathname + event.currentTarget.search);
  }

  function openCreateDialog(date: string) {
    setDraftId(crypto.randomUUID());
    setRestoredDraft(null);
    setCreateDate(date);
    setSelectedDate(date);
    setTaskDueDate(date);
    setAgendaDate(date);
    setCreateMode("task");
  }

  function closeCreateDialog() {
    setCreateDate(null);
  }

  function restoreDraft(draft: ScheduleDraft) {
    const date = draft.event.date;
    navigate(monthHref(date.slice(0, 7), filters, date));
    setDraftId(crypto.randomUUID());
    setRestoredDraft(draft);
    setCreateDate(date);
    setCreateMode(draft.kind);
    setTaskDueDate(date);
    setAgendaDate(date);
  }

  async function saveSchedule(event: FormEvent<HTMLFormElement>, kind: CalendarScheduleKind) {
    event.preventDefault();
    const id = restoredDraft?.kind === kind ? restoredDraft.id : draftId;
    if (!id || saveRequests.current.has(id)) return;

    const body = new FormData(event.currentTarget);
    const fields = Object.fromEntries([...body].map(([name, value]) => [name, String(value)]));
    const date = kind === "task" ? fields.dueDate : fields.scheduledAt;
    const draft: ScheduleDraft = {
      id,
      kind,
      fields,
      event: {
        date,
        id: kind === "task" ? `${id}:${date}` : id,
        projectId: fields.projectId,
        role: fields.assignedRole.trim() || null,
        status: projects.find((project) => project.id === fields.projectId)?.atelier_status ?? "Planning",
        tentative: fields.isTentative === "on",
        time: fields.scheduledTime || null,
        title: fields.title.trim(),
      },
    };
    saveRequests.current.add(id);
    setPendingDrafts((drafts) => [...drafts, draft]);
    setFailedDrafts((drafts) => drafts.filter((item) => item.id !== id));
    closeCreateDialog();
    if (date.startsWith(`${month}-`)) setSelectedDate(date);
    try {
      body.set("kind", kind);
      body.set("requestId", id);
      const response = await fetch("/api/calendar", { method: "POST", body });
      const result: CalendarSaveResult = await response.json();
      if (!response.ok || !result.events) throw new Error(result.error ?? "Jadwal belum dapat dikonfirmasi.");

      const confirmed = result.events;
      confirmedWrites.current.push(confirmed);
      setSnapshots((current) => Object.fromEntries(Object.entries(current).map(([key, data]) => {
        const events = confirmed.filter((item) => item.date.startsWith(`${key}-`));
        const roleOptions = [...new Set([...data.roleOptions, ...events.flatMap((item) => item.role ? [item.role] : [])])].sort();
        return [key, events.length ? { ...data, events: mergeEvents(data.events, events), roleOptions } : data];
      })));
    } catch (error) {
      setFailedDrafts((drafts) => [...drafts, { ...draft, error: error instanceof Error ? error.message : "Jadwal gagal disimpan." }]);
    } finally {
      saveRequests.current.delete(id);
      setPendingDrafts((drafts) => drafts.filter((item) => item.id !== id));
    }
  }

  async function saveNotes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (notesRequests.current.has(month)) return;
    const body = new FormData(event.currentTarget);
    body.set("kind", "notes");
    notesRequests.current.add(month);
    setNotesStatus((status) => ({ ...status, [month]: { pending: true } }));
    try {
      const response = await fetch("/api/calendar", { method: "POST", body });
      const result: { notes?: NonNullable<CalendarMonth["notes"]>; error?: string; conflict?: boolean; current?: NonNullable<CalendarMonth["notes"]> | null } = await response.json();
      if (!response.ok || !result.notes) {
        if (result.conflict) {
          setNotesStatus((status) => ({ ...status, [month]: { error: result.error ?? "Catatan sudah berubah. Periksa versi terbaru sebelum menyimpan.", current: result.current ?? null } }));
          return;
        }
        throw new Error(result.error ?? "Catatan gagal disimpan.");
      }
      const notes = result.notes;
      confirmedNotes.current.set(month, notes);
      setSnapshots((current) => current[month] ? { ...current, [month]: { ...current[month], notes } } : current);
      const version = notesForm.current?.elements.namedItem("updatedAt");
      if (version instanceof HTMLInputElement) version.value = notes.updatedAt;
      setNotesStatus((status) => ({ ...status, [month]: { saved: true } }));
    } catch (error) {
      setNotesStatus((status) => ({ ...status, [month]: { error: error instanceof Error ? error.message : "Catatan gagal disimpan." } }));
    } finally {
      notesRequests.current.delete(month);
    }
  }

  function loadLatestNotes() {
    const latest = notesStatus[month]?.current ?? null;
    const form = notesForm.current;
    if (!form) return;
    const focus = form.elements.namedItem("focus");
    const notes = form.elements.namedItem("notes");
    const version = form.elements.namedItem("updatedAt");
    if (focus instanceof HTMLInputElement) focus.value = latest?.focus ?? "";
    if (notes instanceof HTMLTextAreaElement) notes.value = latest?.notes ?? "";
    if (version instanceof HTMLInputElement) version.value = latest?.updatedAt ?? "";
    if (latest) confirmedNotes.current.set(month, latest);
    else confirmedNotes.current.delete(month);
    setSnapshots((current) => current[month] ? { ...current, [month]: { ...current[month], notes: latest } } : current);
    setNotesStatus((status) => ({ ...status, [month]: {} }));
  }

  function getMonthHref(targetMonth: string, targetDate = selectedDate) {
    return monthHref(targetMonth, filters, targetDate);
  }

  return (
    <>
      {error ? <p className="calendar-error" role="alert">{error}</p> : null}
      {failedDrafts.map((draft) => (
        <div className="calendar-error" key={draft.id} role="alert">
          <strong>{draft.event.title}</strong><p>{draft.error}</p>
          <button className="button-secondary" onClick={() => restoreDraft(draft)} type="button">Buka kembali isian</button>
        </div>
      ))}
      <section className="card calendar-surface" aria-label={`Kalender ${monthTitle}`}>
        <div className="calendar-toolbar">
          <div>
            <p className="muted">Atelier Jakarta · WIB</p>
            <h1>{monthTitle}</h1>
            <p className="calendar-schedule-count">{visibleEvents.length} jadwal bulan ini</p>
          </div>
          <div className="calendar-month-controls">
              <a aria-label="Bulan sebelumnya" className="button-secondary" href={getMonthHref(previousMonth)} onClick={navigateMonth}>
              ‹
              </a>
              <a className="button-secondary" href={getMonthHref(today.slice(0, 7), today)} onClick={navigateMonth}>
              Hari ini
              </a>
              <a aria-label="Bulan berikutnya" className="button-secondary" href={getMonthHref(nextMonth)} onClick={navigateMonth}>
              ›
              </a>
          </div>
        </div>

        <form
          aria-label="Filter kalender"
          className="calendar-filters"
          method="get"
          onSubmit={(event) => {
            event.preventDefault();
            const params = new URLSearchParams();
            for (const [name, value] of new FormData(event.currentTarget)) {
              if (typeof value === "string") params.append(name, value);
            }
            navigate(monthHref(month, calendarLocation(params, today), selectedDate));
          }}
        >
          <input name="month" type="hidden" value={month} />
          <input name="selected" type="hidden" value={selectedDate} />
          <select aria-label="Proyek" className="input" key={`project:${filters.project ?? ""}`} defaultValue={filters.project ?? ""} name="project">
            <option value="">Proyek</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
          <select aria-label="PIC" className="input" key={`role:${filters.role ?? ""}`} defaultValue={filters.role ?? ""} name="role">
            <option value="">PIC</option>
            {roleOptions.map((role) => <option key={role}>{role}</option>)}
          </select>
          <select aria-label="Status proyek" className="input" key={`status:${filters.status ?? ""}`} defaultValue={filters.status ?? ""} name="status">
            <option value="">Status</option>
            {statuses.map((status) => <option key={status}>{status}</option>)}
          </select>
          <button className="button-secondary" type="submit">Terapkan</button>
        </form>

        {readStatus[month] === "error" ? (
          <p className="calendar-read-status" role="status">
            Kalender gagal dimuat. <button className="button-secondary" onClick={() => void refreshMonth(month)} type="button">Coba lagi</button>
          </p>
        ) : null}
        {!snapshot && readStatus[month] !== "error" ? <p className="calendar-read-status" role="status">Memuat jadwal bulan ini…</p> : null}
        {snapshot ? <>
        <div className="calendar-weekdays" aria-hidden="true">
          {weekdays.map((weekday) => <span className="calendar-weekday" key={weekday}>{weekday}</span>)}
        </div>
        <div className="calendar-grid">
          {days.map(({ date, inMonth }) => {
            const dateEvents = eventsByDate.get(date) ?? [];
            const isSelected = selectedDate === date;
            const isToday = today === date;

            return (
              <div
                className={`calendar-day ${inMonth ? "" : "calendar-day-outside"} ${isSelected ? "calendar-day-selected" : ""} ${isToday ? "calendar-day-today" : ""}`}
                key={date}
              >
                <div className="calendar-day-header">
                  <button
                    aria-pressed={isSelected}
                    className="calendar-day-number"
                    disabled={!inMonth}
                    onClick={() => setSelectedDate(date)}
                    type="button"
                  >
                    {Number(date.slice(-2))}
                  </button>
                  {inMonth ? (
                    <button
                      aria-label={`Tambah jadwal ${formatCalendarDate(date)}`}
                      className="calendar-add-button"
                      onClick={() => openCreateDialog(date)}
                      type="button"
                    >
                      +
                    </button>
                  ) : null}
                </div>
                <div className="calendar-day-events">
                  {dateEvents.slice(0, 3).map((event) => {
                    const project = projects.find((option) => option.id === event.projectId);
                    return (
                      <Link
                        className={`calendar-event ${event.tentative ? "calendar-event-tentative" : ""}`}
                        href={`/projects/${event.projectId}`}
                        key={event.id}
                        style={picColor(event.role)}
                        aria-label={pendingEventIds.has(event.id) ? `${event.title} · Menyimpan…` : undefined}
                        title={`${project?.name ?? "Proyek"} · ${event.title}`}
                      >
                        <span className="calendar-event-title">{event.title}</span>
                        {pendingEventIds.has(event.id) ? <span className="calendar-saving">Menyimpan…</span> : null}
                        <span className="calendar-event-meta">
                          {event.role ? `${event.role} · ` : ""}{project?.name ?? "Proyek"}
                        </span>
                      </Link>
                    );
                  })}
                  {dateEvents.length > 3 ? (
                    <button
                      aria-label={`${dateEvents.length - 3} jadwal lainnya pada ${formatCalendarDate(date)}`}
                      className="calendar-more"
                      onClick={() => setSelectedDate(date)}
                      type="button"
                    >
                      +{dateEvents.length - 3}<span className="calendar-more-label"> lainnya</span>
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
        </> : null}
      </section>

      <section className="card calendar-selected-agenda" aria-live="polite">
        <div className="section-heading">
          <div>
            <p className="muted">Agenda tanggal terpilih</p>
            <h2>{formatCalendarDate(selectedDate, { weekday: "long" })}</h2>
          </div>
          <button className="button-secondary" onClick={() => openCreateDialog(selectedDate)} type="button">
            + Tambah jadwal
          </button>
        </div>
        {selectedEvents.length ? (
          <div className="calendar-selected-list">
            {selectedEvents.map((event) => {
              const project = projects.find((option) => option.id === event.projectId);
              return (
                <Link className="calendar-selected-event" href={`/projects/${event.projectId}`} key={`selected-${event.id}`} style={picColor(event.role)}>
                  <span className="calendar-event-kind" aria-hidden="true" />
                  <span className="calendar-selected-event-main">
                    <strong>{event.title}</strong>
                    <small className="muted">{project?.name ?? "Proyek"}{event.role ? ` · ${event.role}` : ""}</small>
                  </span>
                  <span className="calendar-selected-event-meta">
                    {event.time ? `${event.time.slice(0, 5)} WIB · ` : ""}
                    {pendingEventIds.has(event.id) ? "Menyimpan…" : event.tentative ? "Tentatif" : eventStatusLabel(event.status)}
                  </span>
                </Link>
              );
            })}
          </div>
        ) : snapshot ? (
          <p className="muted">Belum ada jadwal pada tanggal ini.</p>
        ) : null}
      </section>

      <Link className="button-secondary" href="/decisions">Buka antrean keputusan</Link>

      {snapshot ? (
        <details className="card calendar-notes" key={month}>
          <summary>
            <span>
              <strong>Catatan bulan ini</strong>
              <small className="muted">Fokus studio · {monthTitle}</small>
            </span>
            <span aria-hidden="true" className="calendar-notes-chevron">⌄</span>
          </summary>
          <form ref={notesForm} className="form-stack" method="post" onSubmit={(event) => void saveNotes(event)} onChange={() => {
            setNotesStatus((status) => ({ ...status, [month]: { ...status[month], saved: false } }));
          }}>
            <input name="month" type="hidden" value={month} />
            <input name="updatedAt" type="hidden" value={snapshot.notes?.updatedAt ?? ""} readOnly />
            <label className="field">
              <span>Fokus bulan ini</span>
              <input className="input" defaultValue={snapshot.notes?.focus ?? ""} disabled={notesStatus[month]?.pending} name="focus" placeholder="Contoh: finalisasi fitting prewedding" />
            </label>
            <label className="field">
              <span>Catatan</span>
              <textarea className="input" defaultValue={snapshot.notes?.notes ?? ""} disabled={notesStatus[month]?.pending} name="notes" rows={3} />
            </label>
            <button className="button-secondary" disabled={notesStatus[month]?.pending} type="submit">
              {notesStatus[month]?.pending ? "Menyimpan…" : "Simpan catatan"}
            </button>
            {notesStatus[month]?.error ? <p className="muted" role="alert">{notesStatus[month].error}</p> : null}
            {notesStatus[month] && Object.prototype.hasOwnProperty.call(notesStatus[month], "current") ? <div className="status status-warning">
              <strong>Versi terbaru dari server</strong>
              <p>Fokus: {notesStatus[month].current?.focus || "—"}</p>
              <p>Catatan: {notesStatus[month].current?.notes || "—"}</p>
              <button className="button-secondary compact-button" onClick={loadLatestNotes} type="button">Muat versi terbaru</button>
            </div> : null}
            {notesStatus[month]?.saved ? <p className="muted" role="status">Catatan tersimpan.</p> : null}
          </form>
        </details>
      ) : null}

      {createDate ? (
        <div className="modal-backdrop calendar-modal-backdrop" onClick={closeCreateDialog} role="presentation">
          <section
            aria-labelledby="calendar-create-title"
            aria-modal="true"
            className="modal-panel calendar-create-dialog"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => { if (event.key === "Escape") closeCreateDialog(); }}
            role="dialog"
            tabIndex={-1}
          >
            <div className="section-heading">
              <div>
                <p className="muted">Jadwal untuk {formatCalendarDate(createDate, { weekday: "long" })}</p>
                <h2 id="calendar-create-title">Tambah ke kalender</h2>
              </div>
              <button aria-label="Tutup" className="button-secondary calendar-dialog-close" onClick={closeCreateDialog} type="button">×</button>
            </div>
            <div className="calendar-create-tabs" role="tablist" aria-label="Jenis jadwal">
              <button aria-selected={createMode === "task"} className={createMode === "task" ? "calendar-create-tab calendar-create-tab-active" : "calendar-create-tab"} onClick={() => setCreateMode("task")} role="tab" type="button">Pekerjaan</button>
              <button aria-selected={createMode === "agenda"} className={createMode === "agenda" ? "calendar-create-tab calendar-create-tab-active" : "calendar-create-tab"} onClick={() => setCreateMode("agenda")} role="tab" type="button">Agenda</button>
            </div>

            {createMode === "task" ? (
              <form className="form-grid calendar-create-form" key={`task:${draftId}`} method="post" onSubmit={(event) => void saveSchedule(event, "task")}>
                <label className="field field-full">
                  <span>Proyek</span>
                  <select className="input" name="projectId" defaultValue={restoredDraft?.kind === "task" ? restoredDraft.fields.projectId : undefined} required>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select>
                </label>
                <label className="field field-full">
                  <span>Nama pekerjaan</span>
                  <input className="input" name="title" defaultValue={restoredDraft?.kind === "task" ? restoredDraft.fields.title : undefined} placeholder="Contoh: fitting pertama" required />
                </label>
                <label className="field">
                  <span>Kategori / tahap</span>
                  <input className="input" name="category" defaultValue={restoredDraft?.kind === "task" ? restoredDraft.fields.category : undefined} placeholder="Pattern, Sewing, Fitting" />
                </label>
                <label className="field">
                  <span>PIC / peran kerja</span>
                  <PicSelect roles={roleOptions} initialRole={restoredDraft?.kind === "task" ? restoredDraft.fields.assignedRole : undefined} />
                </label>
                <label className="field">
                  <span>Tanggal mulai</span>
                  <input className="input" name="startDate" defaultValue={restoredDraft?.kind === "task" ? restoredDraft.fields.startDate : undefined} type="date" />
                </label>
                <label className="field">
                  <span>Tanggal target</span>
                  <input className="input" name="dueDate" onChange={(event) => { setTaskDueDate(event.target.value); if (event.target.value.startsWith(`${month}-`)) setSelectedDate(event.target.value); }} required type="date" value={taskDueDate} />
                </label>
                <label className="field field-full">
                  <span>Status</span>
                  <select className="input" name="status" defaultValue={restoredDraft?.kind === "task" ? restoredDraft.fields.status : "Planning"}>{atelierTaskStatuses.map((status) => <option key={status}>{status}</option>)}</select>
                </label>
                <label className="field field-full">
                  <span>Catatan</span>
                  <textarea className="input" name="notes" defaultValue={restoredDraft?.kind === "task" ? restoredDraft.fields.notes : undefined} rows={3} />
                </label>
                <button className="button field-full" disabled={!projects.length || !taskDueDate} type="submit">Simpan pekerjaan</button>
              </form>
            ) : (
              <form className="form-grid calendar-create-form" key={`agenda:${draftId}`} method="post" onSubmit={(event) => void saveSchedule(event, "agenda")}>
                <label className="field field-full">
                  <span>Proyek</span>
                  <select className="input" name="projectId" defaultValue={restoredDraft?.kind === "agenda" ? restoredDraft.fields.projectId : undefined} required>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select>
                </label>
                <label className="field">
                  <span>Jenis agenda</span>
                  <select className="input" name="entryType" defaultValue={restoredDraft?.kind === "agenda" ? restoredDraft.fields.entryType : undefined}>{timelineEntryTypes.map((type) => <option key={type} value={type}>{timelineEntryTypeLabels[type]}</option>)}</select>
                </label>
                <label className="field">
                  <span>Judul agenda</span>
                  <input className="input" name="title" defaultValue={restoredDraft?.kind === "agenda" ? restoredDraft.fields.title : undefined} placeholder="Contoh: Fitting final" required />
                </label>
                <label className="field">
                  <span>Tanggal</span>
                  <input className="input" name="scheduledAt" onChange={(event) => { setAgendaDate(event.target.value); if (event.target.value.startsWith(`${month}-`)) setSelectedDate(event.target.value); }} required type="date" value={agendaDate} />
                </label>
                <label className="field">
                  <span>Jam WIB</span>
                  <input className="input" name="scheduledTime" defaultValue={restoredDraft?.kind === "agenda" ? restoredDraft.fields.scheduledTime : undefined} type="time" />
                </label>
                <label className="field">
                  <span>PIC / peran kerja</span>
                  <PicSelect roles={roleOptions} initialRole={restoredDraft?.kind === "agenda" ? restoredDraft.fields.assignedRole : undefined} />
                </label>
                <label className="field field-full">
                  <span>Catatan</span>
                  <input className="input" name="notes" defaultValue={restoredDraft?.kind === "agenda" ? restoredDraft.fields.notes : undefined} />
                </label>
                <label className="checkbox-field field-full">
                  <input name="isTentative" defaultChecked={restoredDraft?.kind === "agenda" ? restoredDraft.fields.isTentative === "on" : false} type="checkbox" />
                  <span>Tandai sebagai tentatif</span>
                </label>
                <button className="button field-full" disabled={!projects.length || !agendaDate} type="submit">Simpan agenda</button>
              </form>
            )}
          </section>
        </div>
      ) : null}
    </>
  );
}
