"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { updateMaterialNeedStatusAction } from "@/app/(app)/workspace/actions";
import { materialNeedStatusLabels, materialNeedStatuses, type MaterialNeedStatus } from "@/domain/atelier-production";
import { useRefreshSessionResource } from "@/components/session-resource-provider";

export function MaterialNeedStatusForm({ needId, projectId, status, updatedAt, name }: {
  needId: string; projectId: string; status: MaterialNeedStatus; updatedAt: string; name: string;
}) {
  const router = useRouter();
  const refresh = useRefreshSessionResource();
  const [value, setValue] = useState(status);
  const [version, setVersion] = useState(updatedAt);
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState<{ updatedAt?: string; status?: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const submitting = useRef(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || conflict) return;
    submitting.current = true;
    const data = new FormData(event.currentTarget);
    setMessage("");
    startTransition(async () => {
      try {
        const result = await updateMaterialNeedStatusAction(data);
        if (!result.ok) {
          setConflict(result.conflict ? { updatedAt: result.updatedAt, status: result.currentStatus } : null);
          setMessage(result.error ?? "Kebutuhan bahan belum tersimpan.");
          return;
        }
        if (result.updatedAt) setVersion(result.updatedAt);
        setMessage("Tersimpan.");
        void refresh("/api/materials");
        router.refresh();
      } catch {
        setMessage("Penyimpanan belum dapat dipastikan. Periksa koneksi dan coba lagi.");
      } finally { submitting.current = false; }
    });
  }

  return <div>
    <form className="inline-form" onSubmit={submit}>
      <input name="needId" type="hidden" value={needId} />
      <input name="projectId" type="hidden" value={projectId} />
      <input name="updatedAt" type="hidden" value={version} />
      <select aria-label={`Status ${name}`} className="input" disabled={pending} name="status" value={value} onChange={(event) => setValue(event.target.value as MaterialNeedStatus)}>
        {materialNeedStatuses.map((item) => <option key={item} value={item}>{materialNeedStatusLabels[item]}</option>)}
      </select>
      <button className="button-secondary" disabled={pending || Boolean(conflict)} type="submit">{pending ? "Menyimpan…" : "Update"}</button>
    </form>
    {message ? <p className="muted" role={conflict ? "alert" : "status"}>{message}</p> : null}
    {conflict?.status && materialNeedStatuses.some((item) => item === conflict.status) ? <p className="muted">Status terbaru: {materialNeedStatusLabels[conflict.status as MaterialNeedStatus]}</p> : null}
    {conflict?.updatedAt ? <button className="button-secondary" type="button" onClick={() => { setVersion(conflict.updatedAt!); setConflict(null); setMessage("Data terbaru dimuat. Periksa pilihan Anda sebelum menyimpan."); router.refresh(); }}>Muat data terbaru</button> : null}
  </div>;
}
