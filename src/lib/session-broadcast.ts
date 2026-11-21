export function broadcastSessionChange() {
  try {
    // A random notification only; cached business data stays in memory.
    localStorage.setItem("project-ledger-session-change", crypto.randomUUID());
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
