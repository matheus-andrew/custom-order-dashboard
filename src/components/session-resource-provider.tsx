"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { SessionResources, type ResourceSnapshot, type SessionDraft } from "@/lib/session-resources";
import { broadcastSessionChange } from "@/lib/session-broadcast";
import { captureSessionFormDraft } from "@/lib/session-form-draft";

const Context = createContext<SessionResources | null>(null);
const BusinessRoleContext = createContext<"owner" | "staff">("staff");
const initialSnapshot: ResourceSnapshot<never> = { data: null, loading: false, error: null };

export function SessionResourceProvider({ scope, role, children }: { scope: string; role: "owner" | "staff"; children: ReactNode }) {
  const [store] = useState(() => new SessionResources(scope));
  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    try {
      channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("project-ledger-session");
      if (channel) channel.onmessage = (event: MessageEvent) => { if (event.data === "changed") store.clear(); };
    } catch { /* Storage events and server scope checks still protect the session. */ }
    const onStorage = (event: StorageEvent) => { if (event.key === "project-ledger-session-change") store.clear(); };
    window.addEventListener("storage", onStorage);
    return () => { channel?.close(); window.removeEventListener("storage", onStorage); };
  }, [store]);
  return <Context.Provider value={store}><BusinessRoleContext.Provider value={role}>{children}</BusinessRoleContext.Provider></Context.Provider>;
}

export function useBusinessRole() { return useContext(BusinessRoleContext); }

const temporalInputTypes = new Set(["date", "time", "datetime-local"]);

export function captureTemporalInputDraft(
  event: FormEvent<HTMLFormElement>,
  captureForm: (form: HTMLFormElement) => unknown,
) {
  if (event.target instanceof HTMLInputElement && temporalInputTypes.has(event.target.type)) {
    captureForm(event.currentTarget);
  }
}

export function useSessionResource<T>(key: string, enabled = true) {
  const store = useContext(Context);
  if (!store) throw new Error("SessionResourceProvider is missing");
  const subscribe = useCallback((listener: () => void) => store.subscribe(key, listener), [key, store]);
  const snapshot = useCallback(() => store.snapshot<T>(key), [key, store]);
  const state = useSyncExternalStore(subscribe, snapshot, () => initialSnapshot as ResourceSnapshot<T>);
  useEffect(() => {
    if (!enabled) return;
    void store.refresh(key);
    const refresh = () => { if (document.visibilityState === "visible") void store.refresh(key); };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [enabled, key, store]);
  const refresh = useCallback(() => store.refresh(key, true), [key, store]);
  return { ...state, refresh };
}

export function useRefreshSessionResource() {
  const store = useContext(Context);
  if (!store) throw new Error("SessionResourceProvider is missing");
  return useCallback((key: string) => store.refresh(key, true), [store]);
}

export function useSessionDraft<Data = unknown>(key: string) {
  const store = useContext(Context);
  if (!store) throw new Error("SessionResourceProvider is missing");
  const subscribe = useCallback((listener: () => void) => store.subscribe(`draft:${key}`, listener), [key, store]);
  const snapshot = useCallback(() => store.draft<Data>(key), [key, store]);
  const draft = useSyncExternalStore(subscribe, snapshot, () => null);
  const currentDraft = useRef(draft);
  useLayoutEffect(() => { currentDraft.current = draft; }, [draft]);
  const setDraft = useCallback((value: SessionDraft<Data>) => {
    currentDraft.current = value;
    store.setDraft(key, value);
  }, [key, store]);
  const clearDraft = useCallback(() => {
    currentDraft.current = null;
    store.clearDraft(key);
  }, [key, store]);
  const captureForm = useCallback((form: HTMLFormElement, addFields?: (draft: SessionDraft<Data>) => Record<string, string>) => {
    const existing = currentDraft.current;
    if (existing?.pending || existing?.completed) return existing;
    const captured = captureSessionFormDraft(existing, new FormData(form), () => crypto.randomUUID());
    const nextDraft = addFields
      ? { ...captured, fields: { ...captured.fields, ...addFields(captured) } }
      : captured;
    currentDraft.current = nextDraft;
    store.setDraft(key, nextDraft);
    return nextDraft;
  }, [key, store]);
  return { draft, setDraft, clearDraft, captureForm };
}

export function useEndSession() {
  const store = useContext(Context);
  if (!store) throw new Error("SessionResourceProvider is missing");
  return useCallback(() => {
    store.clear();
    broadcastSessionChange();
  }, [store]);
}
