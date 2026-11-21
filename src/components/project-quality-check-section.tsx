"use client";

import { useMemo, useState } from "react";
import { CreateQualityCheckForm, QualityCheckStatusForm } from "@/components/quality-check-forms";
import type { ProjectQualityCheckSnapshot, ProjectQualityStatus } from "@/domain/atelier-production";
import { compareVersionTimestamps } from "@/domain/version-timestamp";

type QualityCheckUpdate = { id: string; status: ProjectQualityStatus; updated_at: string };

export function ProjectQualityCheckSection({ initialEntries, projectId }: { initialEntries: ProjectQualityCheckSnapshot[]; projectId: string }) {
  const [createdEntries, setCreatedEntries] = useState<ProjectQualityCheckSnapshot[]>([]);
  const [updatedEntries, setUpdatedEntries] = useState<QualityCheckUpdate[]>([]);
  const entries = useMemo(() => {
    const initialIds = new Set(initialEntries.map((entry) => entry.id));
    const currentEntries = initialEntries.map((entry) => {
      const update = updatedEntries.find((item) => item.id === entry.id);
      return update && compareVersionTimestamps(update.updated_at, entry.updated_at) > 0
        ? { ...entry, status: update.status, updated_at: update.updated_at }
        : entry;
    });
    const newEntries = createdEntries.filter((entry) => !initialIds.has(entry.id));
    return [...currentEntries, ...newEntries].sort((a, b) => a.sort_order - b.sort_order);
  }, [createdEntries, initialEntries, updatedEntries]);

  return <section className="card">
    <div className="section-heading">
      <div>
        <p className="page-kicker">Finalisasi produksi</p>
        <h2>Checklist kualitas</h2>
        <p className="muted">{entries.filter((check) => check.status === "passed").length} dari {entries.length} pemeriksaan lulus</p>
      </div>
    </div>
    {entries.length ? (
      <div className="list">
        {entries.map((check) => (
          <div className="row quality-check-row" key={check.id}>
            <div><strong>{check.title}</strong>{check.notes ? <p className="muted">{check.notes}</p> : null}</div>
            <QualityCheckStatusForm
              checkId={check.id}
              key={`${check.id}-status`}
              onSaved={(status, updatedAt) => setUpdatedEntries((current) => [
                ...current.filter((entry) => entry.id !== check.id),
                { id: check.id, status, updated_at: updatedAt },
              ])}
              projectId={projectId}
              status={check.status}
              title={check.title}
              updatedAt={check.updated_at}
            />
          </div>
        ))}
      </div>
    ) : <p className="muted">Belum ada pemeriksaan kualitas.</p>}
    <CreateQualityCheckForm
      onCreated={(check) => setCreatedEntries((current) => current.some((entry) => entry.id === check.id)
        ? current
        : [...current, check])}
      projectId={projectId}
    />
  </section>;
}
