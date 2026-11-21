"use client";

import { useLayoutEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { createStockPurchaseOnceAction } from "./actions";
import { useRefreshSessionResource, useSessionDraft } from "@/components/session-resource-provider";

export function CreateStockPurchaseForm({ children, draftKey, dialog }: { children: ReactNode; draftKey: string; dialog: boolean }) {
  const router = useRouter();
  const refresh = useRefreshSessionResource();
  const { draft, setDraft, clearDraft } = useSessionDraft(`stock-purchase:${draftKey}`);
  const formRef = useRef<HTMLFormElement>(null);
  const restored = useRef(false);
  const submitting = useRef(false);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  useLayoutEffect(() => {
    if (restored.current || !draft || !formRef.current) return;
    restored.current = true;
    for (const [name, value] of Object.entries(draft.fields)) {
      const element = formRef.current.elements.namedItem(name);
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) element.value = value;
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
    setMessage("");
    startTransition(async () => {
      try {
        const result = await createStockPurchaseOnceAction(data);
        if (!result.ok) {
          setDraft({ requestId, fields, pending: false, error: result.error ?? "Pembelian belum tersimpan." });
          return;
        }
        await refresh("/api/materials");
        if (form.isConnected) {
          clearDraft();
          form.reset();
          if (dialog) router.push("/materials");
          else setMessage("Pembelian stok tersimpan.");
        } else {
          setDraft({ requestId, fields, pending: false, error: null, completed: true });
        }
      } catch {
        setDraft({ requestId, fields, pending: false, error: "Pembelian belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi tanpa mengubah isian." });
      } finally { submitting.current = false; }
    });
  }

  const isPending = pending || Boolean(draft?.pending);
  return <form ref={formRef} className="form-stack" onSubmit={submit} onChange={(event) => {
    if (!draft || draft.pending || draft.completed) return;
    const fields = Object.fromEntries([...new FormData(event.currentTarget)].map(([name, value]) => [name, String(value)]));
    setDraft({ ...draft, fields });
  }}>
    <div inert={isPending || Boolean(draft?.completed)} style={{ display: "contents" }}>{children}</div>
    {draft?.error ? <p className="status status-danger" role="alert">{draft.error}</p> : null}
    {draft?.completed ? <p role="status">Pembelian tersimpan saat Anda berpindah halaman.</p> : null}
    {message ? <p role="status">{message}</p> : null}
    <div className="form-actions">{draft?.completed ? <button className="button-secondary" type="button" onClick={() => { formRef.current?.reset(); restored.current = false; clearDraft(); }}>Catat pembelian lain</button> : <button className="button" disabled={isPending} type="submit">{isPending ? "Mencatat…" : "Catat Pembelian"}</button>}</div>
  </form>;
}
