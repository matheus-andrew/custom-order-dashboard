"use client";

import { useState } from "react";
import Link from "@/components/app-link";
import { DecisionStatusForm } from "@/components/decision-status-form";
import { CreateDecisionForm } from "./create-decision-form";
import { atelierDecisionStatuses, atelierDecisionStatusLabels } from "@/domain/atelier-production";
import type { DecisionSnapshot } from "@/domain/decision-snapshot";
import { useSessionResource } from "@/components/session-resource-provider";
import { LocalListToolbar } from "@/components/local-list-toolbar";
import { compareNullableDate, searchListItems } from "@/lib/local-list";

export default function DecisionsPage() {
  const { data, loading, error, sessionChanged, refresh } = useSessionResource<DecisionSnapshot>("/api/decisions");
  const projects = data?.projects ?? [];
  const decisions = data?.decisions ?? [];
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortMode, setSortMode] = useState("server");
  const matchingDecisions = searchListItems(decisions, query, (decision) => [
    decision.title,
    decision.projects?.name,
    decision.assigned_to,
    decision.reviewer_region,
    decision.notes,
    atelierDecisionStatusLabels[decision.status],
  ]).filter((decision) => statusFilter === "all" || decision.status === statusFilter);
  const visibleDecisions = [...matchingDecisions].sort((left, right) => {
    if (sortMode === "server") return 0;
    if (sortMode === "soonest") return compareNullableDate(left.target_date, right.target_date);
    if (!left.target_date && right.target_date) return 1;
    if (left.target_date && !right.target_date) return -1;
    return (right.target_date ?? "").localeCompare(left.target_date ?? "");
  });
  const controlsChanged = Boolean(query) || statusFilter !== "all" || sortMode !== "server";

  return (
    <>
      <header className="page-header">
        <div><p className="muted">Keputusan desain dan pekerjaan yang perlu ditinjau</p><h1>Keputusan</h1><p className="muted">Catat opsi yang perlu persetujuan agar review tidak hilang di chat.</p></div>
        {data ? <span className="status status-warning">{decisions.filter((decision) => decision.status === "needs_checking" || decision.status === "tentative").length} menunggu</span> : null}
      </header>

      {error ? <div className="status status-warning" role="alert">{data ? "Menampilkan data terakhir. " : ""}{error} <button className="button-secondary" onClick={() => sessionChanged ? window.location.reload() : void refresh()} type="button">{sessionChanged ? "Muat ulang" : "Coba lagi"}</button></div> : null}
      {!data && !error ? <p role="status">Memuat keputusan…</p> : null}

      {data ? <section className="content-grid" aria-busy={loading}>
        <article className="card">
          <div className="section-heading"><div><p className="muted">Tambahkan konteks</p><h2>Keputusan baru</h2></div></div>
          {projects.length ? (
            <CreateDecisionForm projects={projects} />
          ) : <p className="muted">Buat proyek terlebih dahulu.</p>}
        </article>

        <article className="card">
          <div className="section-heading"><div><p className="muted">Review aktif</p><h2>Antrean keputusan</h2></div><span className="status status-info">{decisions.length} item</span></div>
          {decisions.length ? <LocalListToolbar
            countLabel="keputusan"
            displayCount={visibleDecisions.length}
            filter={statusFilter}
            filterLabel="Status"
            filterOptions={[{ label: "Semua status", value: "all" }, ...atelierDecisionStatuses.map((status) => ({ label: atelierDecisionStatusLabels[status], value: status }))]}
            onFilterChange={setStatusFilter}
            onQueryChange={setQuery}
            onReset={() => { setQuery(""); setStatusFilter("all"); setSortMode("server"); }}
            onSortChange={setSortMode}
            query={query}
            queryLabel="Cari keputusan"
            queryPlaceholder="Judul, proyek, PIC, atau catatan"
            resetDisabled={!controlsChanged}
            sort={sortMode}
            sortLabel="Urutkan target"
            sortOptions={[{ label: "Urutan tersedia", value: "server" }, { label: "Target terdekat", value: "soonest" }, { label: "Target terjauh", value: "latest" }]}
            totalCount={decisions.length}
          /> : null}
          {decisions.length && visibleDecisions.length ? (
            <div className="list">
              {visibleDecisions.map((decision) => (
                <div className="decision-card" key={decision.id}>
                  <div className="section-heading"><div><h3>{decision.title}</h3><p className="muted">{decision.projects?.name ?? "Proyek"}{decision.assigned_to ? ` · ${decision.assigned_to}` : ""}{decision.reviewer_region ? ` · ${decision.reviewer_region}` : ""}</p></div><span className={`status ${decision.status === "approved" ? "status-success" : decision.status === "changes_requested" ? "status-danger" : "status-warning"}`}>{atelierDecisionStatusLabels[decision.status]}</span></div>
                  {decision.target_date ? <p className="muted">Target {new Date(`${decision.target_date}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}</p> : null}
                  {decision.notes ? <p>{decision.notes}</p> : null}
                  <div className="decision-actions">
                    <Link className="button-secondary" href={`/projects/${decision.project_id}`}>Buka proyek</Link>
                    <DecisionStatusForm decisionId={decision.id} projectId={decision.project_id} status={decision.status} updatedAt={decision.updated_at} />
                  </div>
                </div>
              ))}
            </div>
          ) : decisions.length ? <div className="empty-state"><h3>Tidak ada keputusan yang cocok</h3><p className="muted">Ubah pencarian atau filter status.</p></div> : <div className="empty-state"><h3>Belum ada keputusan yang tercatat</h3><p className="muted">Tambahkan review yang butuh persetujuan atau pilih status tentative untuk opsi yang masih menunggu.</p></div>}
        </article>
      </section> : null}
    </>
  );
}
