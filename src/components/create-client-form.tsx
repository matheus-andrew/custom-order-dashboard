"use client";

import { useLayoutEffect, useRef, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { createClientAction } from "@/app/(app)/clients/actions";
import { useRefreshSessionResource, useSessionDraft } from "@/components/session-resource-provider";

export function CreateClientForm({ children }: { children: ReactNode }) {
  const router = useRouter();
  const refreshResource = useRefreshSessionResource();
  const { draft, setDraft, clearDraft } = useSessionDraft("client:create");
  const formRef = useRef<HTMLFormElement>(null);
  const restored = useRef(false);
  const submitting = useRef(false);
  const [pending, startTransition] = useTransition();
  useLayoutEffect(() => {
    if (restored.current || !draft || !formRef.current) return;
    restored.current = true;
    for (const [name, value] of Object.entries(draft.fields)) {
      const input = formRef.current.elements.namedItem(name);
      if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) input.value = value;
    }
  }, [draft]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || draft?.pending || draft?.completed) return;
    submitting.current = true;
    const form = event.currentTarget;
    const data = new FormData(form);
    const requestId = draft?.requestId ?? crypto.randomUUID();
    const fields = Object.fromEntries([...data].map(([name, value]) => [name, String(value)]));
    data.set("requestId", requestId);
    setDraft({ requestId, fields, pending: true, error: null });
    startTransition(async () => {
      try {
        const result = await createClientAction(data);
        if (!result.ok) {
          setDraft({ requestId, fields, pending: false, error: result.error ?? "Klien belum tersimpan." });
          return;
        }
        void refreshResource("/api/clients");
        if (form.isConnected) { clearDraft(); router.push("/clients"); }
        else setDraft({ requestId, fields, pending: false, error: null, completed: true });
      } catch {
        setDraft({ requestId, fields, pending: false, error: "Klien belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi tanpa mengubah isian." });
      } finally { submitting.current = false; }
    });
  }

  const isPending = pending || Boolean(draft?.pending);
  return <form ref={formRef} className="card form-grid" onSubmit={submit} onChange={event => {
    if (draft?.pending || draft?.completed) return;
    const fields = Object.fromEntries([...new FormData(event.currentTarget)].map(([name, value]) => [name, String(value)]));
    setDraft({ requestId: draft?.requestId ?? crypto.randomUUID(), fields, pending: false, error: draft?.error ?? null });
  }}>
    <div inert={isPending || Boolean(draft?.completed)} style={{ display: "contents" }}>{children}</div>
    {draft?.error ? <p className="status status-warning field-full" role="alert">{draft.error}</p> : null}
    {draft?.completed ? <p className="field-full" role="status">Klien tersimpan saat Anda berpindah halaman.</p> : null}
    <div className="form-actions field-full">{draft?.completed ? <button className="button-secondary" type="button" onClick={() => { formRef.current?.reset(); restored.current = false; clearDraft(); }}>Tambah klien lain</button> : <button className="button" disabled={isPending} type="submit">{isPending ? "Menyimpan…" : "Simpan Klien"}</button>}</div>
  </form>;
}
