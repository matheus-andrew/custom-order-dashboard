"use client";

import { useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { updateClientAction } from "@/app/(app)/clients/actions";
import { useRefreshSessionResource } from "@/components/session-resource-provider";

type CurrentClient = { id: string; name: string; phone: string | null; email: string | null; notes: string | null; xmin: string };

export function VersionedClientForm({ children, clientId, initialVersion }: { children: ReactNode; clientId: string; initialVersion: string }) {
  const [version, setVersion] = useState(initialVersion);
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState<{ current?: CurrentClient } | null>(null);
  const [pending, startTransition] = useTransition();
  const submitting = useRef(false);
  const refreshResource = useRefreshSessionResource();
  const router = useRouter();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || conflict) return;
    submitting.current = true;
    const data = new FormData(event.currentTarget);
    setMessage("");
    startTransition(async () => {
      try {
        const result = await updateClientAction(data);
        if (!result.ok) {
          setConflict(result.conflict ? { current: result.current } : null);
          setMessage(result.error ?? "Klien belum tersimpan.");
          return;
        }
        void refreshResource("/api/clients");
        void refreshResource("/api/projects");
        router.push(`/clients/${clientId}`);
      } catch {
        setMessage("Perubahan belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi.");
      } finally { submitting.current = false; }
    });
  }

  return <form className="card form-grid" onSubmit={submit}>
    <input name="clientId" type="hidden" value={clientId} />
    <input name="version" type="hidden" value={version} />
    <div inert={pending} style={{ display: "contents" }}>{children}</div>
    {message ? <p className="status status-warning field-full" role="alert">{message}</p> : null}
    {conflict?.current ? <div className="field-full">
      <strong>Data terbaru di server</strong>
      <p className="muted">Nama: {conflict.current.name} · Nomor: {conflict.current.phone || "—"}</p>
      <p className="muted">Email: {conflict.current.email || "—"}</p>
      <p className="muted">Catatan: {conflict.current.notes || "—"}</p>
      <button className="button-secondary" type="button" onClick={() => {
        setVersion(conflict.current!.xmin);
        setConflict(null);
        setMessage("Data terbaru ditampilkan. Periksa isian Anda sebelum menyimpan kembali.");
        router.refresh();
      }}>Muat data terbaru</button>
    </div> : null}
    <div className="form-actions field-full"><button className="button" disabled={pending || Boolean(conflict)} type="submit">{pending ? "Menyimpan…" : "Simpan Perubahan"}</button></div>
  </form>;
}
