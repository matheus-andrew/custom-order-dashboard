"use client";

import { useLayoutEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { addStaffMemberAction, removeStaffMemberAction } from "./actions";
import { useRefreshSessionResource, useSessionDraft } from "@/components/session-resource-provider";

export function AddStaffForm() {
  const { draft, setDraft, clearDraft } = useSessionDraft("settings:add-staff");
  const refresh = useRefreshSessionResource();
  const formRef = useRef<HTMLFormElement>(null);
  const restored = useRef(false);
  const submitting = useRef(false);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  useLayoutEffect(() => {
    if (restored.current || !draft || !formRef.current) return;
    restored.current = true;
    const element = formRef.current.elements.namedItem("email");
    if (element instanceof HTMLInputElement) element.value = draft.fields.email ?? "";
  }, [draft]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || draft?.pending || draft?.completed) return;
    submitting.current = true;
    const form = event.currentTarget;
    const data = new FormData(form);
    const requestId = draft?.requestId ?? crypto.randomUUID();
    const fields = { email: String(data.get("email") ?? "") };
    setDraft({ requestId, fields, pending: true, error: null });
    setMessage("");
    startTransition(async () => {
      try {
        const result = await addStaffMemberAction(data);
        if (!result.ok) {
          setDraft({ requestId, fields, pending: false, error: result.error ?? "Staf belum ditambahkan." });
          return;
        }
        void refresh("/api/settings");
        if (form.isConnected) { clearDraft(); form.reset(); setMessage("Staf berhasil ditambahkan."); }
        else setDraft({ requestId, fields, pending: false, error: null, completed: true });
      } catch {
        setDraft({ requestId, fields, pending: false, error: "Penambahan staf belum dapat dipastikan. Periksa koneksi dan coba lagi." });
      } finally { submitting.current = false; }
    });
  }

  const isPending = pending || Boolean(draft?.pending);
  return <form ref={formRef} className="form-stack" onSubmit={submit} onChange={(event) => {
    if (draft?.pending || draft?.completed) return;
    setDraft({ requestId: draft?.requestId ?? crypto.randomUUID(), fields: { email: String(new FormData(event.currentTarget).get("email") ?? "") }, pending: false, error: draft?.error ?? null });
  }}>
    <div className="field"><label htmlFor="email">Email staf</label><input className="input" id="email" name="email" placeholder="staff@email.com" required type="email" disabled={isPending || Boolean(draft?.completed)} /></div>
    {draft?.error ? <p className="status status-danger" role="alert">{draft.error}</p> : null}
    {draft?.completed ? <p role="status">Staf berhasil ditambahkan saat Anda berpindah halaman.</p> : null}
    {message ? <p role="status">{message}</p> : null}
    <div className="form-actions">{draft?.completed ? <button className="button-secondary" type="button" onClick={() => { formRef.current?.reset(); restored.current = false; clearDraft(); }}>Tambah staf lain</button> : <button className="button" disabled={isPending} type="submit">{isPending ? "Menambahkan…" : "Tambah staf"}</button>}</div>
  </form>;
}

export function RemoveStaffButton({ memberId }: { memberId: string }) {
  const refresh = useRefreshSessionResource();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const submitting = useRef(false);
  return <div>
    <button className="button-secondary compact-button" disabled={pending} type="button" onClick={() => {
      if (submitting.current) return;
      submitting.current = true;
      const data = new FormData(); data.set("memberId", memberId); setMessage("");
      startTransition(async () => {
        try {
          const result = await removeStaffMemberAction(data);
          if (!result.ok) { setMessage(result.error ?? "Staf belum dihapus."); return; }
          await refresh("/api/settings");
        } catch { setMessage("Penghapusan staf belum dapat dipastikan. Periksa koneksi dan coba lagi."); }
        finally { submitting.current = false; }
      });
    }}>{pending ? "Menghapus…" : "Hapus"}</button>
    {message ? <p className="status status-danger" role="alert">{message}</p> : null}
  </div>;
}
