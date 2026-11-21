"use client";

import { useState } from "react";
import { formatCalendarDate, toCalendarDateKey } from "@/domain/atelier-production";
import { projectHealthLabels, projectHealthTones } from "@/domain/project-health";
import { projectStatusLabels } from "@/domain/project-status";
import { formatRupiah } from "@/lib/format";
import { compareLocaleText, searchListItems } from "@/lib/local-list";
import type { ProjectListSnapshot } from "@/lib/projects/list";
import { useSessionResource } from "@/components/session-resource-provider";
import { LocalListToolbar } from "@/components/local-list-toolbar";
import Link from "@/components/app-link";

type ProjectSummary = ProjectListSnapshot[number];

function projectStatusLabel(summary: ProjectSummary) {
  return summary.project.financial_tracking_enabled
    ? projectStatusLabels[summary.project.status]
    : summary.project.atelier_status ?? "Operasional";
}

export default function ProjectsPage() {
  const { data, loading, error, sessionChanged, refresh } = useSessionResource<ProjectListSnapshot>("/api/projects");
  const projectSummaries = data ?? [];
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortMode, setSortMode] = useState("recent");
  const statusOptions = [...new Set(projectSummaries.map(projectStatusLabel))].sort(compareLocaleText);
  const matchingProjects = searchListItems(projectSummaries, query, (summary) => [
    summary.project.name,
    summary.context,
    summary.upcoming?.title,
    projectStatusLabel(summary),
  ]).filter((summary) => statusFilter === "all" || projectStatusLabel(summary) === statusFilter);
  const visibleProjects = [...matchingProjects].sort((left, right) => {
    if (sortMode === "name") return compareLocaleText(left.project.name, right.project.name);
    if (sortMode === "deadline") {
      const leftDate = left.project.deadline_date;
      const rightDate = right.project.deadline_date;
      if (!leftDate && rightDate) return 1;
      if (leftDate && !rightDate) return -1;
      return (leftDate ?? "").localeCompare(rightDate ?? "");
    }
    return 0;
  });
  const controlsChanged = Boolean(query) || statusFilter !== "all" || sortMode !== "recent";
  return (
    <>
      <header className="page-header">
        <div>
          <p className="muted">Alur quote sampai profit aktual</p>
          <h1>Proyek</h1>
        </div>
        <Link className="button" href="/projects/new">
          Proyek Baru
        </Link>
      </header>

      {error ? <div className="status status-warning" role="alert">{data ? "Menampilkan data terakhir. " : ""}{error} <button className="button-secondary" onClick={() => sessionChanged ? window.location.reload() : void refresh()} type="button">{sessionChanged ? "Muat ulang" : "Coba lagi"}</button></div> : null}
      {!data && !error ? <p role="status">Memuat proyek…</p> : null}
      {data ? <section className="table-shell" aria-busy={loading}>
        {projectSummaries.length > 0 ? <LocalListToolbar
          countLabel="proyek"
          displayCount={visibleProjects.length}
          filter={statusFilter}
          filterLabel="Status"
          filterOptions={[{ label: "Semua status", value: "all" }, ...statusOptions.map((status) => ({ label: status, value: status }))]}
          onFilterChange={setStatusFilter}
          onQueryChange={setQuery}
          onReset={() => { setQuery(""); setStatusFilter("all"); setSortMode("recent"); }}
          onSortChange={setSortMode}
          query={query}
          queryLabel="Cari proyek"
          queryPlaceholder="Nama, klien, atau agenda"
          resetDisabled={!controlsChanged}
          sort={sortMode}
          sortLabel="Urutkan"
          sortOptions={[{ label: "Urutan terbaru", value: "recent" }, { label: "Nama A–Z", value: "name" }, { label: "Deadline terdekat", value: "deadline" }]}
          totalCount={projectSummaries.length}
        /> : null}
        {projectSummaries.length > 0 && visibleProjects.length > 0 ? (
          <table className="data-table project-tracker-table" aria-label="Progres produksi proyek" role="table">
            <thead>
              <tr>
                <th>Proyek</th>
                <th>Tahap</th>
                <th>Status</th>
                <th>Agenda Berikutnya</th>
              </tr>
            </thead>
            <tbody>
              {visibleProjects.map(({ context, stages, upcoming, health, project }) => (
                <tr key={project.id} role="row">
                  <td>
                    <Link href={`/projects/${project.id}`}>
                      <strong>{project.name}</strong>
                    </Link>
                    {context ? <p className="project-tracker-detail">{context}</p> : null}
                    {project.financial_tracking_enabled ? <p className="project-tracker-detail">Harga deal {formatRupiah(project.quoted_amount)}</p> : null}
                    {project.deadline_date ? <p className="project-tracker-detail">Deadline {formatCalendarDate(toCalendarDateKey(project.deadline_date), { year: "numeric" })}</p> : null}
                  </td>
                  <td>
                    <span className="project-tracker-mobile-label">Tahap</span>
                    {stages.length ? (
                      <ul className="project-tracker-stages">
                        {stages.map(({ name, done, total }) => (
                          <li key={name}>
                            <div><span>{name}</span><span className="muted">{total ? `${done}/${total}` : "—"}</span></div>
                            <progress aria-label={name} max={total || 1} value={done} />
                          </li>
                        ))}
                      </ul>
                    ) : <span className="muted">Belum ada checklist</span>}
                  </td>
                  <td>
                    <span className="project-tracker-mobile-label">Status</span>
                    <div className="project-tracker-status">
                      <span className={`status ${project.financial_tracking_enabled ? "status-warning" : "status-info"}`}>{project.financial_tracking_enabled ? projectStatusLabels[project.status] : project.atelier_status ?? "Operasional"}</span>
                      {health ? <span className={`status status-${projectHealthTones[health]}`}>{projectHealthLabels[health]}</span> : null}
                    </div>
                  </td>
                  <td>
                    <span className="project-tracker-mobile-label">Agenda Berikutnya</span>
                    {upcoming ? (
                      <div className="project-tracker-agenda">
                        <time dateTime={upcoming.date}>{formatCalendarDate(upcoming.date)}{upcoming.time ? ` · ${upcoming.time.slice(0, 5)} WIB` : ""}</time>
                        <span>{upcoming.title}{upcoming.tentative ? " · Tentatif" : ""}</span>
                      </div>
                    ) : <span className="muted">Belum ada agenda</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : projectSummaries.length > 0 ? (
          <div className="empty-state">
            <h2>Tidak ada proyek yang cocok</h2>
            <p className="muted">Ubah pencarian atau filter status untuk melihat proyek lain.</p>
          </div>
        ) : (
          <div className="empty-state">
            <h2>Belum ada proyek</h2>
            <p className="muted">
              Buat proyek pertama setelah klien dibuat. Profit summary akan
              dihitung dari payment dan expense yang melekat ke proyek.
            </p>
          </div>
        )}
      </section> : null}
    </>
  );
}
