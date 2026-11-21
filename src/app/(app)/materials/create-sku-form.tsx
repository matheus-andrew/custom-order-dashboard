"use client";

import { useLayoutEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { createMaterialItemAction } from "./actions";
import { useRefreshSessionResource, useSessionDraft } from "@/components/session-resource-provider";
import { captureSessionFormDraft } from "@/lib/session-form-draft";

export function CreateSkuForm({ children, draftKey, nextStep }: { children: ReactNode; draftKey: string; nextStep?: "purchaseStock" }) {
  const router = useRouter();
  const refresh = useRefreshSessionResource();
  const { draft, setDraft, clearDraft } = useSessionDraft(`material-sku:${draftKey}`);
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
        const result = await createMaterialItemAction(data);
        if (!result.ok) {
          setDraft({ requestId, fields, pending: false, error: result.error ?? "SKU belum tersimpan." });
          return;
        }
        await refresh("/api/materials");
        if (form.isConnected) {
          clearDraft();
          form.reset();
          if (nextStep === "purchaseStock") router.push("/materials?purchaseStock=1");
          else setMessage("SKU tersimpan.");
        } else {
          setDraft({ requestId, fields, pending: false, error: null, completed: true });
        }
      } catch {
        setDraft({ requestId, fields, pending: false, error: "Penyimpanan belum dapat dipastikan. Periksa koneksi dan coba lagi tanpa mengubah isian." });
      } finally { submitting.current = false; }
    });
  }

  const isPending = pending || Boolean(draft?.pending);
  return <form ref={formRef} className="form-stack" onSubmit={submit} onChange={(event) => {
    if (draft?.pending || draft?.completed) return;
    setDraft(captureSessionFormDraft(draft, new FormData(event.currentTarget), () => crypto.randomUUID()));
  }}>
    {nextStep ? <input name="nextStep" type="hidden" value={nextStep} /> : null}
    <div inert={isPending || Boolean(draft?.completed)} style={{ display: "contents" }}>{children}</div>
    {draft?.error ? <p className="status status-danger" role="alert">{draft.error}</p> : null}
    {draft?.completed ? <p role="status">SKU tersimpan saat Anda berpindah halaman.</p> : null}
    {message ? <p role="status">{message}</p> : null}
    <div className="form-actions">{draft?.completed ? <button className="button-secondary" type="button" onClick={() => { formRef.current?.reset(); restored.current = false; clearDraft(); }}>Tambah SKU lain</button> : <button className="button" disabled={isPending} type="submit">{isPending ? "Menyimpan…" : "Simpan SKU"}</button>}</div>
  </form>;
}
