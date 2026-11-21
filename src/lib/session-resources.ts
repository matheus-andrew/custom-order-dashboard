export type ResourceSnapshot<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
  sessionChanged?: boolean;
};

export type SessionDraft<Data = unknown> = {
  requestId: string;
  fields: Record<string, string>;
  pending: boolean;
  error: string | null;
  completed?: boolean;
  uncertain?: boolean;
  duplicate?: boolean;
  data?: Data;
};

const empty: ResourceSnapshot<never> = { data: null, loading: false, error: null };
const revokedSnapshot: ResourceSnapshot<never> = { data: null, loading: false, error: "Sesi berubah. Muat ulang halaman untuk melanjutkan.", sessionChanged: true };
export const SESSION_RESOURCE_FRESHNESS_MS = 30_000;

/** In-memory snapshots belong to one authenticated profile and one business. */
export class SessionResources {
  private snapshots = new Map<string, ResourceSnapshot<unknown>>();
  private listeners = new Map<string, Set<() => void>>();
  private requests = new Map<string, { sequence: number; promise: Promise<void> }>();
  private drafts = new Map<string, SessionDraft<unknown>>();
  private lastUpdatedAt = new Map<string, number>();
  private sequence = 0;
  private revoked = false;

  constructor(
    private readonly scope: string,
    private readonly now: () => number = Date.now,
    private readonly freshnessMs = SESSION_RESOURCE_FRESHNESS_MS,
  ) {}

  snapshot<T>(key: string): ResourceSnapshot<T> {
    return (this.snapshots.get(key) ?? (this.revoked ? revokedSnapshot : empty)) as ResourceSnapshot<T>;
  }

  subscribe(key: string, listener: () => void) {
    const listeners = this.listeners.get(key) ?? new Set();
    listeners.add(listener);
    this.listeners.set(key, listeners);
    return () => { listeners.delete(listener); if (!listeners.size) this.listeners.delete(key); };
  }

  draft<Data = unknown>(key: string): SessionDraft<Data> | null {
    return (this.drafts.get(key) as SessionDraft<Data> | undefined) ?? null;
  }

  setDraft<Data>(key: string, draft: SessionDraft<Data>) {
    if (this.revoked) return;
    this.drafts.set(key, draft);
    this.listeners.get(`draft:${key}`)?.forEach((listener) => listener());
  }

  clearDraft(key: string) {
    if (!this.drafts.delete(key)) return;
    this.listeners.get(`draft:${key}`)?.forEach((listener) => listener());
  }

  private set(key: string, value: ResourceSnapshot<unknown>) {
    this.snapshots.set(key, value);
    this.listeners.get(key)?.forEach((listener) => listener());
  }

  clear(message = "Sesi berubah. Muat ulang halaman untuk melanjutkan.") {
    this.revoked = true;
    this.requests.clear();
    this.lastUpdatedAt.clear();
    for (const key of this.drafts.keys()) this.clearDraft(key);
    for (const key of new Set([...this.snapshots.keys(), ...[...this.listeners.keys()].filter((key) => !key.startsWith("draft:"))])) {
      this.set(key, { data: null, loading: false, error: message, sessionChanged: true });
    }
  }

  refresh(key: string, invalidate = false): Promise<void> {
    if (this.revoked) return Promise.resolve();
    const existing = this.requests.get(key);
    if (existing && !invalidate) return existing.promise;
    const current = this.snapshot(key);
    const updatedAt = this.lastUpdatedAt.get(key);
    if (!invalidate && current.data !== null && !current.error && updatedAt !== undefined && this.now() - updatedAt < this.freshnessMs) {
      return Promise.resolve();
    }
    const sequence = ++this.sequence;
    this.set(key, { ...this.snapshot(key), loading: true, error: null });
    const promise = (async () => {
      try {
        const response = await Promise.resolve().then(() => fetch(key, { cache: "no-store", headers: { "x-ledger-scope": this.scope } }));
        if ([401, 403, 409].includes(response.status)) {
          if (this.requests.get(key)?.sequence === sequence) this.clear();
          return;
        }
        if (!response.ok) throw new Error("read failed");
        const data: unknown = await response.json();
        if (!this.revoked && this.requests.get(key)?.sequence === sequence) {
          this.lastUpdatedAt.set(key, this.now());
          this.set(key, { data, loading: false, error: null });
        }
      } catch {
        if (!this.revoked && this.requests.get(key)?.sequence === sequence) {
          this.set(key, { ...this.snapshot(key), loading: false, error: "Data terbaru belum dapat dimuat. Periksa koneksi dan coba lagi." });
        }
      } finally {
        if (this.requests.get(key)?.sequence === sequence) this.requests.delete(key);
      }
    })();
    this.requests.set(key, { sequence, promise });
    return promise;
  }
}
