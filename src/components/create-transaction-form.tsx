"use client";

import { useLayoutEffect, useRef, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { createPaymentAction } from "@/app/(app)/payments/actions";
import { createExpenseAction } from "@/app/(app)/expenses/actions";
import { useRefreshSessionResource, useSessionDraft } from "@/components/session-resource-provider";

export function CreateTransactionForm({ children, kind, disabled }: { children: ReactNode; kind: "payments" | "expenses"; disabled: boolean }) {
  const router = useRouter();
  const refresh = useRefreshSessionResource();
  const { draft, setDraft, clearDraft } = useSessionDraft(`transaction:${kind}:new`);
  const formRef = useRef<HTMLFormElement>(null);
  const restored = useRef(false);
  const submitting = useRef(false);
  const [pending, startTransition] = useTransition();
  const label = kind === "payments" ? "Pembayaran" : "Pengeluaran";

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
    startTransition(async () => {
      try {
        const result = kind === "payments" ? await createPaymentAction(data) : await createExpenseAction(data);
        if (!result.ok) {
          setDraft({ requestId, fields, pending: false, error: result.error ?? `${label} belum tersimpan.` });
          return;
        }
        void refresh(`/api/${kind}`);
        void refresh("/api/projects");
        if (form.isConnected) {
          clearDraft();
          router.push(result.redirectTo ?? `/${kind}`);
        } else {
          setDraft({ requestId, fields, pending: false, error: null, completed: true });
        }
      } catch {
        setDraft({ requestId, fields, pending: false, error: `${label} belum dapat dipastikan tersimpan. Periksa koneksi dan coba lagi tanpa mengubah isian.` });
      } finally { submitting.current = false; }
    });
  }

  const isPending = pending || Boolean(draft?.pending);
  return <form ref={formRef} className="card form-grid" onSubmit={submit} onChange={(event) => {
    if (draft?.pending || draft?.completed) return;
    const fields = Object.fromEntries([...new FormData(event.currentTarget)].map(([name, value]) => [name, String(value)]));
    setDraft({ requestId: draft?.requestId ?? crypto.randomUUID(), fields, pending: false, error: draft?.error ?? null });
  }}>
    <div inert={isPending || Boolean(draft?.completed)} style={{ display: "contents" }}>{children}</div>
    {draft?.error ? <p className="status status-warning field-full" role="alert">{draft.error}</p> : null}
    {draft?.completed ? <p className="field-full" role="status">{label} tersimpan saat Anda berpindah halaman.</p> : null}
    <div className="form-actions field-full">{draft?.completed ? <button className="button-secondary" type="button" onClick={() => { formRef.current?.reset(); restored.current = false; clearDraft(); }}>Catat transaksi lain</button> : <button className="button" disabled={disabled || isPending} type="submit">{isPending ? "Menyimpan…" : `Simpan ${label}`}</button>}</div>
  </form>;
}
