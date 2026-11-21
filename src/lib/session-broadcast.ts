const storageKey = "project-ledger-session-change";

export function subscribeToSessionChanges(onChange: () => void) {
  let channel: BroadcastChannel | null = null;
  try {
    channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("project-ledger-session");
    if (channel) channel.onmessage = (event: MessageEvent) => { if (event.data === "changed") onChange(); };
  } catch {
    // Storage events and server scope checks remain available.
  }

  const onStorage = (event: StorageEvent) => { if (event.key === storageKey) onChange(); };
  window.addEventListener("storage", onStorage);
  return () => {
    channel?.close();
    window.removeEventListener("storage", onStorage);
  };
}

export function broadcastSessionChange() {
  try {
    // A random notification only; cached business data stays in memory.
    localStorage.setItem(storageKey, crypto.randomUUID());
  } catch {
    // BroadcastChannel and the server scope check remain available.
  }
  if (typeof BroadcastChannel !== "undefined") {
    try {
      const channel = new BroadcastChannel("project-ledger-session");
      channel.postMessage("changed");
      channel.close();
    } catch {
      // The server still validates the session on every resource refresh.
    }
  }
}
