"use client";

import { Zap } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";

const PendingContext = createContext<Dispatch<SetStateAction<number>> | null>(null);

export function usePendingOverlay(pending: boolean) {
  const setPendingCount = useContext(PendingContext);

  useEffect(() => {
    if (!pending || !setPendingCount) return;

    setPendingCount((count) => count + 1);
    return () => setPendingCount((count) => count - 1);
  }, [pending, setPendingCount]);
}

export function PendingRoute() {
  usePendingOverlay(true);
  return null;
}

export function PendingOverlayProvider({ children }: { children: ReactNode }) {
  const [pendingCount, setPendingCount] = useState(0);
  const [delayElapsed, setDelayElapsed] = useState(false);
  const previousFocus = useRef<HTMLElement | null>(null);
  const isPending = pendingCount > 0;
  const visible = isPending && delayElapsed;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (isPending) {
        const activeElement = document.activeElement;
        previousFocus.current = activeElement instanceof HTMLElement ? activeElement : null;
      }
      setDelayElapsed(isPending);
    }, isPending ? 200 : 0);

    return () => window.clearTimeout(timer);
  }, [isPending]);

  useEffect(() => {
    if (visible || !previousFocus.current) return;

    if (document.activeElement === document.body && previousFocus.current.isConnected) {
      previousFocus.current.focus({ preventScroll: true });
    }
    previousFocus.current = null;
  }, [visible]);

  return (
    <PendingContext.Provider value={setPendingCount}>
      <div aria-busy={visible || undefined} inert={visible}>{children}</div>
      <div role="status" className={visible ? "pending-overlay" : undefined}>
        {visible ? (
          <div className="pending-overlay-content">
            <div className="pending-overlay-logo" aria-hidden="true">
              <span className="pending-overlay-ring" />
              <span className="brand-mark"><Zap size={22} /></span>
            </div>
            <span>Memuat…</span>
          </div>
        ) : null}
      </div>
    </PendingContext.Provider>
  );
}
