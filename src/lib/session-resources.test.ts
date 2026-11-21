import { afterEach, describe, expect, it, vi } from "vitest";
import { SessionResources } from "./session-resources";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

afterEach(() => vi.unstubAllGlobals());

describe("business session resources", () => {
  it("shows confirmed data during refresh and retains it when refresh fails", async () => {
    const request = deferred<Response>();
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ total: 5 })).mockReturnValueOnce(request.promise);
    vi.stubGlobal("fetch", fetcher);
    const store = new SessionResources("profile-a:business-a");
    await store.refresh("/api/example");
    const refreshing = store.refresh("/api/example", true);
    expect(store.snapshot("/api/example")).toMatchObject({ data: { total: 5 }, loading: true });
    request.resolve(new Response(null, { status: 503 }));
    await refreshing;
    expect(store.snapshot("/api/example")).toMatchObject({ data: { total: 5 }, loading: false, error: expect.any(String) });
    expect(fetcher.mock.calls[0][1]).toMatchObject({ cache: "no-store", headers: { "x-ledger-scope": "profile-a:business-a" } });
  });

  it("replaces the stale snapshot and clears the refresh error after a successful retry", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ value: "confirmed" }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ value: "recovered" }));
    vi.stubGlobal("fetch", fetcher);
    const store = new SessionResources("profile-a:business-a");

    await store.refresh("/api/example");
    await store.refresh("/api/example", true);
    expect(store.snapshot("/api/example")).toMatchObject({
      data: { value: "confirmed" },
      loading: false,
      error: expect.any(String),
    });

    const retry = store.refresh("/api/example", true);
    expect(store.snapshot("/api/example")).toMatchObject({ data: { value: "confirmed" }, loading: true, error: null });
    await retry;

    expect(store.snapshot("/api/example")).toEqual({ data: { value: "recovered" }, loading: false, error: null });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("deduplicates reads and ignores an older response after invalidation", async () => {
    const oldRequest = deferred<Response>();
    const newRequest = deferred<Response>();
    const fetcher = vi.fn().mockReturnValueOnce(oldRequest.promise).mockReturnValueOnce(newRequest.promise);
    vi.stubGlobal("fetch", fetcher);
    const store = new SessionResources("scope");
    const first = store.refresh("/api/example");
    expect(store.refresh("/api/example")).toBe(first);
    const fresh = store.refresh("/api/example", true);
    newRequest.resolve(Response.json({ value: "new" }));
    await fresh;
    oldRequest.resolve(Response.json({ value: "old" }));
    await first;
    expect(store.snapshot("/api/example").data).toEqual({ value: "new" });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("reuses a fresh snapshot and only revalidates after expiry or an explicit mutation refresh", async () => {
    let now = 1_000;
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ value: "confirmed" }))
      .mockResolvedValueOnce(Response.json({ value: "newer" }))
      .mockResolvedValueOnce(Response.json({ value: "saved" }));
    vi.stubGlobal("fetch", fetcher);
    const store = new SessionResources("profile-a:business-a", () => now, 5_000);

    await store.refresh("/api/example");
    await store.refresh("/api/example");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(store.snapshot("/api/example").data).toEqual({ value: "confirmed" });

    now += 5_001;
    const staleRefresh = store.refresh("/api/example");
    expect(store.snapshot("/api/example")).toMatchObject({ data: { value: "confirmed" }, loading: true });
    await staleRefresh;
    expect(store.snapshot("/api/example").data).toEqual({ value: "newer" });

    await store.refresh("/api/example", true);
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(store.snapshot("/api/example").data).toEqual({ value: "saved" });
  });

  it("clears all cached business data when access changes", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ private: "value" })).mockResolvedValueOnce(new Response(null, { status: 409 })));
    const store = new SessionResources("old-scope");
    await store.refresh("/api/one");
    await store.refresh("/api/two");
    expect(store.snapshot("/api/one").data).toBeNull();
    expect(store.snapshot("/api/two")).toMatchObject({ data: null, loading: false, error: expect.any(String) });
    expect(store.snapshot("/api/not-yet-opened")).toMatchObject({ data: null, sessionChanged: true });
  });

  it("does not restore a response that finishes after the session cache is revoked", async () => {
    const request = deferred<Response>();
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(request.promise));
    const store = new SessionResources("profile-a:business-a");

    const pending = store.refresh("/api/example");
    store.clear("Sesi berakhir.");
    request.resolve(Response.json({ value: "old-session" }));
    await pending;

    expect(store.snapshot("/api/example")).toMatchObject({
      data: null,
      loading: false,
      error: "Sesi berakhir.",
      sessionChanged: true,
    });
  });

  it("keeps an unfinished draft in the same session and clears it on logout", () => {
    const store = new SessionResources("profile-a:business-a");
    const draft = { requestId: "request-1", fields: { title: "Draft" }, pending: false, error: "Offline" };
    store.setDraft("agenda:project-a", draft);
    expect(store.draft("agenda:project-a")).toEqual(draft);
    expect(new SessionResources("profile-b:business-b").draft("agenda:project-a")).toBeNull();
    store.clear();
    expect(store.draft("agenda:project-a")).toBeNull();
    store.setDraft("agenda:project-a", draft);
    expect(store.draft("agenda:project-a")).toBeNull();
  });

  it("keeps the same resource URL isolated when the business scope changes", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ business: "business-a" }))
      .mockResolvedValueOnce(Response.json({ business: "business-b" }));
    vi.stubGlobal("fetch", fetcher);
    const businessA = new SessionResources("profile-a:business-a");
    const businessB = new SessionResources("profile-a:business-b");

    await businessA.refresh("/api/projects");
    expect(businessB.snapshot("/api/projects").data).toBeNull();

    await businessB.refresh("/api/projects");

    expect(businessA.snapshot("/api/projects").data).toEqual({ business: "business-a" });
    expect(businessB.snapshot("/api/projects").data).toEqual({ business: "business-b" });
    expect(fetcher.mock.calls.map(([url, options]) => [url, options?.headers])).toEqual([
      ["/api/projects", { "x-ledger-scope": "profile-a:business-a" }],
      ["/api/projects", { "x-ledger-scope": "profile-a:business-b" }],
    ]);
  });
});
