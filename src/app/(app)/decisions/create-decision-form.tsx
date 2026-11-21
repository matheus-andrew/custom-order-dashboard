"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createDecisionAction } from "@/app/(app)/workspace/actions";
import { atelierDecisionStatusLabels, atelierDecisionStatuses } from "@/domain/atelier-production";
import { useRefreshSessionResource } from "@/components/session-resource-provider";

export function CreateDecisionForm({ projects }: { projects: { id: string; name: string }[] }) {
  const router = useRouter();
  const refreshResource = useRefreshSessionResource();
  const requestId = useRef<string | null>(null);
  const submitting = useRef(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    const form = event.currentTarget;
    const data = new FormData(form);
    requestId.current ??= crypto.randomUUID();
    data.set("requestId", requestId.current);
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await createDecisionAction(data);
        if (!result.ok) {
          setMessage({ text: result.error ?? "Keputusan belum tersimpan.", error: true });
          return;
        }
        requestId.current = null;
        form.reset();
        setMessage({ text: "Keputusan tersimpan.", error: false });
        void refreshResource("/api/decisions");
        router.refresh();
      } catch {
        setMessage({ text: "Keputusan belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi tanpa mengubah isian.", error: true });
      } finally {
        submitting.current = false;
      }
    });
  }

  return (
    <form onSubmit={submit} className="form-grid">
      <label className="field field-full"><span>Proyek</span><select className="input" disabled={pending} name="projectId" required>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
      <label className="field field-full"><span>Yang perlu diputuskan</span><input className="input" disabled={pending} name="title" placeholder="Contoh: pilih arah draping bodice" required /></label>
      <label className="field"><span>Penanggung jawab review</span><input className="input" disabled={pending} name="assignedTo" placeholder="Nama atau peran" /></label>
      <label className="field"><span>Lokasi / zona reviewer</span><input className="input" disabled={pending} name="reviewerRegion" placeholder="Jepang" /></label>
      <label className="field"><span>Target review</span><input className="input" disabled={pending} name="targetDate" type="date" /></label>
      <label className="field"><span>Status awal</span><select className="input" disabled={pending} defaultValue="needs_checking" name="status">{atelierDecisionStatuses.map((status) => <option key={status} value={status}>{atelierDecisionStatusLabels[status]}</option>)}</select></label>
      <label className="field field-full"><span>Catatan / opsi</span><textarea className="input" disabled={pending} name="notes" rows={3} /></label>
      {message ? <p className="field-full" role={message.error ? "alert" : "status"}>{message.text}</p> : null}
      <button className="button field-full" disabled={pending} type="submit">{pending ? "Menyimpan…" : "Simpan keputusan"}</button>
    </form>
  );
}
