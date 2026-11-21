"use client";

import { useCallback, useLayoutEffect, useRef, useSyncExternalStore, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { createBusinessOnceAction } from "@/app/onboarding/actions";
import { PendingSubmitButton } from "@/components/pending-submit-button";
import AppLink from "@/components/app-link";
import { broadcastSessionChange } from "@/lib/session-broadcast";

type BusinessDraft = {
  requestId: string;
  fields: Record<string, string>;
  pending: boolean;
  error: string | null;
  uncertain?: boolean;
  conflict?: boolean;
  completed?: boolean;
};

const drafts = new Map<string, BusinessDraft>();
const listeners = new Map<string, Set<() => void>>();

function subscribe(key: string, listener: () => void) {
  const entries = listeners.get(key) ?? new Set();
  entries.add(listener);
  listeners.set(key, entries);
  return () => {
    entries.delete(listener);
    if (!entries.size) listeners.delete(key);
  };
}

function snapshot(key: string) {
  return typeof window === "undefined" ? null : drafts.get(key) ?? null;
}

function saveDraft(key: string, draft: BusinessDraft) {
  drafts.set(key, draft);
  listeners.get(key)?.forEach((listener) => listener());
}

function clearDraft(key: string) {
  drafts.delete(key);
  listeners.get(key)?.forEach((listener) => listener());
}

export function BusinessCreationForm({ scope, children }: { scope: string; children: ReactNode }) {
  const key = `business:create:${scope}`;
  const subscribeToDraft = useCallback((listener: () => void) => subscribe(key, listener), [key]);
  const readDraft = useCallback(() => snapshot(key), [key]);
  const draft = useSyncExternalStore(subscribeToDraft, readDraft, () => null);
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const restored = useRef(false);
  const submitting = useRef(false);
  const [pending, startTransition] = useTransition();

  useLayoutEffect(() => {
    if (restored.current || !draft || !formRef.current) return;
    restored.current = true;
    for (const [name, value] of Object.entries(draft.fields)) {
      const input = formRef.current.elements.namedItem(name);
      if (input instanceof HTMLInputElement || input instanceof HTMLSelectElement) input.value = value;
    }
  }, [draft]);

  useLayoutEffect(() => {
    if (!pending && draft?.pending) {
      saveDraft(key, { ...draft, pending: false, uncertain: true, error: "Status pembuatan bisnis belum dapat dipastikan. Coba simpan ulang dengan isian yang sama." });
    }
  }, [draft, key, pending]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || draft?.pending || draft?.uncertain || draft?.conflict || draft?.completed) return;
    submitting.current = true;
    const form = event.currentTarget;
    const data = new FormData(form);
    const requestId = draft?.requestId ?? crypto.randomUUID();
    const fields = {
      businessName: String(data.get("businessName") ?? ""),
      businessType: String(data.get("businessType") ?? "fashion_designer"),
    };
    data.set("requestId", requestId);
    saveDraft(key, { requestId, fields, pending: true, error: null });

    startTransition(async () => {
      try {
        const result = await createBusinessOnceAction(data);
        if (!result.ok) {
          saveDraft(key, { requestId, fields, pending: false, error: result.error, uncertain: result.uncertain, conflict: "conflict" in result && result.conflict });
          return;
        }

        broadcastSessionChange();
        if (form.isConnected) {
          clearDraft(key);
          router.replace("/calendar");
          router.refresh();
        } else {
          saveDraft(key, { requestId, fields, pending: false, error: null, completed: true });
        }
      } catch {
        saveDraft(key, { requestId, fields, pending: false, error: "Status pembuatan bisnis belum dapat dipastikan. Coba simpan ulang dengan isian yang sama.", uncertain: true });
      } finally {
        submitting.current = false;
      }
    });
  }

  const isPending = pending || Boolean(draft?.pending);
  const locked = isPending || Boolean(draft?.uncertain) || Boolean(draft?.conflict) || Boolean(draft?.completed);

  return (
    <form ref={formRef} className="auth-card" onSubmit={submit} onChange={(event) => {
      if (locked) return;
      const data = new FormData(event.currentTarget);
      saveDraft(key, {
        requestId: draft?.requestId ?? crypto.randomUUID(),
        fields: { businessName: String(data.get("businessName") ?? ""), businessType: String(data.get("businessType") ?? "fashion_designer") },
        pending: false,
        error: null,
      });
    }}>
      <input type="hidden" name="requestId" value={draft?.requestId ?? ""} readOnly />
      <fieldset className="form-stack" disabled={locked} style={{ border: 0, margin: 0, minWidth: 0, padding: 0 }}>
        {children}
      </fieldset>
      {draft?.error ? <p className="status status-danger" role="alert">{draft.error}</p> : null}
      {draft?.completed ? <p className="status status-info" role="status">Bisnis tersimpan saat Anda berpindah halaman. <AppLink href="/calendar">Buka kalender</AppLink></p> : null}
      <div className="form-actions">
        {draft?.conflict ? <button className="button-secondary" type="button" onClick={() => { clearDraft(key); router.refresh(); }}>Muat onboarding terbaru</button>
          : draft?.uncertain ? <button className="button" type="button" disabled={isPending} onClick={() => formRef.current?.requestSubmit()}>{isPending ? "Membuat bisnis…" : "Coba simpan ulang"}</button>
          : draft?.completed ? <button className="button" type="button" onClick={() => router.replace("/calendar")}>Buka kalender</button>
          : <PendingSubmitButton className="button" pendingLabel="Membuat bisnis…">Buat Bisnis</PendingSubmitButton>}
      </div>
    </form>
  );
}
