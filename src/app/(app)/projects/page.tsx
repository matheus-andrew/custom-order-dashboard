"use client";

import { formatCalendarDate, toCalendarDateKey } from "@/domain/atelier-production";
import { projectHealthLabels, projectHealthTones } from "@/domain/project-health";
import { projectStatusLabels } from "@/domain/project-status";
import { formatRupiah } from "@/lib/format";
import type { ProjectListSnapshot } from "@/lib/projects/list";
import { useSessionResource } from "@/components/session-resource-provider";
import Link from "@/components/app-link";

export default function ProjectsPage() {
  const { data, loading, error, sessionChanged, refresh } = useSessionResource<ProjectListSnapshot>("/api/projects");
  const projectSummaries = data ?? [];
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
        {projectSummaries.length > 0 ? (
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
              {projectSummaries.map(({ context, stages, upcoming, health, project }) => (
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
