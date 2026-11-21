import { afterEach, describe, expect, it, vi } from "vitest";
import { SessionResources } from "./session-resources";
import { subscribeToSessionChanges } from "./session-broadcast";

afterEach(() => vi.unstubAllGlobals());

async function createStoreWithPrivateSnapshot() {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ private: "value" })));
  const store = new SessionResources("profile-a:business-a");
  await store.refresh("/api/private");
  return store;
}

describe("session change notifications", () => {
  it("revokes the cached snapshot when another tab broadcasts through BroadcastChannel", async () => {
    const listeners = new Map<string, (event: StorageEvent) => void>();
    const addEventListener = vi.fn((name: string, listener: (event: StorageEvent) => void) => listeners.set(name, listener));
    const removeEventListener = vi.fn((name: string) => listeners.delete(name));
    vi.stubGlobal("window", { addEventListener, removeEventListener });
    class Channel {
      static instances: Channel[] = [];
      onmessage: ((event: MessageEvent) => void) | null = null;
      close = vi.fn();
      constructor(readonly name: string) { Channel.instances.push(this); }
    }
    vi.stubGlobal("BroadcastChannel", Channel);
    const store = await createStoreWithPrivateSnapshot();
    const onChange = vi.fn(() => store.clear());

    const unsubscribe = subscribeToSessionChanges(onChange);
    const channel = Channel.instances[0];
    expect(channel.name).toBe("project-ledger-session");
    channel.onmessage?.({ data: "changed" } as MessageEvent);
    channel.onmessage?.({ data: "unrelated" } as MessageEvent);

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(store.snapshot("/api/private")).toMatchObject({ data: null, sessionChanged: true });
    unsubscribe();
    expect(channel.close).toHaveBeenCalledOnce();
    expect(removeEventListener).toHaveBeenCalledWith("storage", expect.any(Function));
  });

  it("revokes the cached snapshot through storage when BroadcastChannel is unavailable", async () => {
    const listeners = new Map<string, (event: StorageEvent) => void>();
    vi.stubGlobal("window", {
      addEventListener: (name: string, listener: (event: StorageEvent) => void) => listeners.set(name, listener),
      removeEventListener: (name: string) => listeners.delete(name),
    });
    vi.stubGlobal("BroadcastChannel", undefined);
    const store = await createStoreWithPrivateSnapshot();
    const onChange = vi.fn(() => store.clear());

    const unsubscribe = subscribeToSessionChanges(onChange);
    listeners.get("storage")?.({ key: "unrelated" } as StorageEvent);
    listeners.get("storage")?.({ key: "project-ledger-session-change" } as StorageEvent);

    expect(onChange).toHaveBeenCalledOnce();
    expect(store.snapshot("/api/private")).toMatchObject({ data: null, sessionChanged: true });
    unsubscribe();
    expect(listeners.has("storage")).toBe(false);
  });
});
