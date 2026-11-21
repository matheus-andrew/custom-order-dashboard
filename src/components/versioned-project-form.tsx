"use client";

import { useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useRefreshSessionResource } from "@/components/session-resource-provider";

type CurrentProject = {
  name: string;
  atelier_status: string | null;
  atelier_type: string | null;
  atelier_group: string | null;
  atelier_stage: string | null;
  atelier_owner: string | null;
  atelier_workflow: string | null;
  notes: string | null;
};
type SaveResult = { ok: boolean; error?: string; conflict?: boolean; updatedAt?: string; current?: CurrentProject };

export function VersionedProjectForm({ action, children, className, projectId, updatedAt, buttonClassName, buttonLabel }: {
  action: (formData: FormData) => Promise<SaveResult>;
  children: ReactNode;
  className: string;
  projectId: string;
  updatedAt: string;
  buttonClassName: string;
  buttonLabel: string;
}) {
  const router = useRouter();
  const refresh = useRefreshSessionResource();
  const [version, setVersion] = useState(updatedAt);
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState<SaveResult | null>(null);
  const submitting = useRef(false);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || conflict) return;
    submitting.current = true;
    const data = new FormData(event.currentTarget);
    setMessage("");
    startTransition(async () => {
      try {
        const result = await action(data);
        if (!result.ok) {
          setConflict(result.conflict ? result : null);
          setMessage(result.error ?? "Perubahan belum tersimpan.");
          return;
        }
        if (result.updatedAt) setVersion(result.updatedAt);
        setMessage("Tersimpan.");
        void refresh("/api/projects");
        void refresh("/api/decisions");
        router.refresh();
      } catch {
        setMessage("Perubahan belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi.");
      } finally {
        submitting.current = false;
      }
    });
  }

  const current = conflict?.current;
  return (
    <form className={className} onSubmit={submit}>
      <input name="projectId" type="hidden" value={projectId} />
      <input name="updatedAt" type="hidden" value={version} />
      <div inert={pending} style={{ display: "contents" }}>{children}</div>
      {message ? <p className="muted field-full" role={conflict ? "alert" : "status"}>{message}</p> : null}
      {current ? <div className="field-full" aria-label="Data proyek terbaru">
        <strong>Data terbaru di server</strong>
        <p className="muted">{current.name} · {current.atelier_status ?? "Belum ada status"}</p>
        <p className="muted">Jenis: {current.atelier_type || "—"} · Kelompok: {current.atelier_group || "—"} · Tahap: {current.atelier_stage || "—"}</p>
        <p className="muted">PIC: {current.atelier_owner || "—"} · Alur: {current.atelier_workflow || "—"}</p>
        <p className="muted">Catatan: {current.notes || "—"}</p>
      </div> : null}
      {conflict?.updatedAt ? <button className="button-secondary field-full" type="button" onClick={() => {
        setVersion(conflict.updatedAt!);
        setConflict(null);
        setMessage("Data terbaru ditampilkan. Periksa isian Anda sebelum menyimpan kembali.");
        router.refresh();
      }}>Muat data terbaru</button> : null}
      <button className={buttonClassName} disabled={pending || Boolean(conflict)} type="submit">{pending ? "Menyimpan…" : buttonLabel}</button>
    </form>
  );
}
