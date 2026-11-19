"use client";

import { ActionForm } from "@/components/action-form";
import { useMemo, useState } from "react";
import { createMeasurementSetAction } from "@/app/(app)/atelier/actions";
import { defaultMeasurementFields } from "@/domain/measurements";

type MeasurementHistoryItem = {
  createdAt: string;
  id: string;
  measuredAt: string;
  measurements: Record<string, string>;
  notes: string | null;
  projectName: string | null;
  title: string;
};

type MeasurementProfileEditorProps = {
  clientId: string;
  clientName: string;
  history: MeasurementHistoryItem[];
};

function formatDateTime(date: string) {
  return new Date(date).toLocaleString("id-ID", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function MeasurementProfileEditor({
  clientId,
  clientName,
  history,
}: MeasurementProfileEditorProps) {
  const latest = history[0];
  const [isEditing, setIsEditing] = useState(!latest);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const measuredAt = useMemo(() => new Date().toISOString().slice(0, 10), []);

  return (
    <section className="card measurement-profile-card">
      <div className="section-heading">
        <div>
          <p className="page-kicker">Ukuran klien</p>
          <h2>Profil ukuran saat ini</h2>
          {latest ? (
            <p className="muted">
              Terakhir disimpan {formatDateTime(latest.createdAt)}
              {latest.projectName ? ` / ${latest.projectName}` : ""}
            </p>
          ) : (
            <p className="muted">Belum ada ukuran tersimpan.</p>
          )}
        </div>
        <div className="button-row">
          <button
            className="button-secondary compact-button"
            onClick={() => setIsHistoryOpen(true)}
            type="button"
          >
            Riwayat
          </button>
          {latest && !isEditing ? (
            <button
              className="button compact-button"
              onClick={() => setIsEditing(true)}
              type="button"
            >
              Edit
            </button>
          ) : null}
        </div>
      </div>

      <ActionForm action={createMeasurementSetAction} className="form-stack">
        <input name="clientId" type="hidden" value={clientId} />
        <input name="returnTo" type="hidden" value={`/clients/${clientId}`} />
        <input
          name="title"
          type="hidden"
          value={latest ? `Update ukuran ${clientName}` : `Ukuran ${clientName}`}
        />
        <input name="measuredAt" type="hidden" value={measuredAt} />

        <div className="measurement-grid measurement-profile-grid">
          {defaultMeasurementFields.map((field) => (
            <div className="field measurement-profile-field" key={field.key}>
              <label htmlFor={`current-${field.key}`}>{field.label}</label>
              <input
                className="input"
                defaultValue={latest?.measurements[field.key] ?? ""}
                disabled={!isEditing}
                id={`current-${field.key}`}
                name={field.key}
                placeholder="-"
              />
            </div>
          ))}
        </div>

        <div className="field">
          <label htmlFor="measurementNotes">Catatan ukuran</label>
          <textarea
            className="textarea"
            defaultValue={latest?.notes ?? ""}
            disabled={!isEditing}
            id="measurementNotes"
            name="notes"
            placeholder="-"
          />
        </div>

        {isEditing ? (
          <div className="form-actions measurement-profile-actions">
            {latest ? (
              <button
                className="button-secondary"
                onClick={() => setIsEditing(false)}
                type="button"
              >
                Batal
              </button>
            ) : null}
            <button className="button" type="submit">
              Simpan Ukuran
            </button>
          </div>
        ) : null}
      </ActionForm>

      {isHistoryOpen ? (
        <div className="modal-backdrop" role="presentation">
          <div
            aria-labelledby="measurement-history-title"
            aria-modal="true"
            className="modal-panel"
            role="dialog"
          >
            <div className="section-heading">
              <div>
                <p className="page-kicker">Riwayat ukuran</p>
                <h2 id="measurement-history-title">Perubahan ukuran</h2>
              </div>
              <button
                className="button-secondary compact-button"
                onClick={() => setIsHistoryOpen(false)}
                type="button"
              >
                Tutup
              </button>
            </div>

            {history.length > 0 ? (
              <div className="history-list">
                {history.map((item) => (
                  <article className="history-item" key={item.id}>
                    <div className="section-heading">
                      <div>
                        <strong>{item.title}</strong>
                        <p className="muted">
                          Disimpan {formatDateTime(item.createdAt)}
                          {item.projectName ? ` / ${item.projectName}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="measurement-history-grid">
                      {defaultMeasurementFields.map((field) => (
                        <div className="history-measurement" key={field.key}>
                          <span>{field.label}</span>
                          <strong>{item.measurements[field.key] || "-"}</strong>
                        </div>
                      ))}
                    </div>
                    {item.notes ? <p className="muted">{item.notes}</p> : null}
                  </article>
                ))}
              </div>
            ) : (
              <p className="muted">Belum ada riwayat ukuran.</p>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
