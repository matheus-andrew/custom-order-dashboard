"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { updateDecisionStatusAction } from "@/app/(app)/workspace/actions";
import { atelierDecisionStatusLabels, atelierDecisionStatuses, type AtelierDecisionStatus } from "@/domain/atelier-production";
import { useRefreshSessionResource } from "@/components/session-resource-provider";

export function DecisionStatusForm({ decisionId, projectId, status, updatedAt, label = "Status keputusan" }: {
  decisionId: string; projectId: string; status: AtelierDecisionStatus; updatedAt: string; label?: string;
}) {
  const router = useRouter();
  const refreshResource = useRefreshSessionResource();
  const [value, setValue] = useState(status);
  const [version, setVersion] = useState(updatedAt);
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState<{ updatedAt?: string; status?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || conflict) return;
    submitting.current = true;
    const formData = new FormData(event.currentTarget);
    setMessage("");
    setSaving(true);
    void (async () => {
      try {
        const result = await updateDecisionStatusAction(formData);
        if (!result.ok) {
          setConflict(result.conflict ? { updatedAt: result.updatedAt, status: result.currentStatus } : null);
          setMessage(result.error ?? "Keputusan belum tersimpan.");
          return;
        }
        setVersion(result.updatedAt ?? version);
        setConflict(null);
        setMessage("Tersimpan.");
        void refreshResource("/api/decisions");
        router.refresh();
      } catch {
        setMessage("Keputusan belum tersimpan. Periksa koneksi dan coba lagi.");
      } finally {
        submitting.current = false;
        setSaving(false);
      }
    })();
  }

  return (
    <div>
      <form onSubmit={submit} className="inline-form">
        <input name="decisionId" type="hidden" value={decisionId} />
        <input name="projectId" type="hidden" value={projectId} />
        <input name="updatedAt" type="hidden" value={version} />
        <select aria-label={label} className="input" disabled={saving} name="status" value={value} onChange={(event) => setValue(event.target.value as AtelierDecisionStatus)}>
          {atelierDecisionStatuses.map((item) => <option key={item} value={item}>{atelierDecisionStatusLabels[item]}</option>)}
        </select>
          <button className="button-secondary" disabled={saving || Boolean(conflict)} type="submit">{saving ? "Menyimpan…" : "Perbarui"}</button>
      </form>
      {message ? <p className="muted" role={conflict ? "alert" : "status"}>{message}</p> : null}
      {conflict?.status && atelierDecisionStatuses.some((item) => item === conflict.status) ? <p className="muted">Status terbaru: {atelierDecisionStatusLabels[conflict.status as AtelierDecisionStatus]}</p> : null}
      {conflict?.updatedAt ? <button className="button-secondary" type="button" onClick={() => { setVersion(conflict.updatedAt!); setConflict(null); setMessage("Data terbaru dimuat. Periksa pilihan Anda sebelum menyimpan."); router.refresh(); }}>Muat data terbaru</button> : null}
    </div>
  );
}
