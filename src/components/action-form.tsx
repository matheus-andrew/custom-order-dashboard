"use client";

import { useCallback, useLayoutEffect, useRef } from "react";
import type { ComponentPropsWithoutRef } from "react";
import { useFormStatus } from "react-dom";
import { usePendingOverlay } from "@/components/pending-overlay";
import { broadcastSessionChange } from "@/lib/session-broadcast";

function ActionStatus({ onIdle, onSettled, blocking }: { onIdle: () => void; onSettled?: () => void; blocking: boolean }) {
  const { pending } = useFormStatus();
  const wasPending = useRef(false);
  usePendingOverlay(pending && blocking);

  useLayoutEffect(() => {
    if (!pending) {
      onIdle();
      if (wasPending.current) onSettled?.();
    }
    wasPending.current = pending;
  }, [pending, onIdle, onSettled]);

  return null;
}

type ActionFormProps = Omit<ComponentPropsWithoutRef<"form">, "action" | "onSubmit" | "onSubmitCapture"> & {
  action: (formData: FormData) => void | Promise<void>;
  changesSession?: boolean;
  onSettled?: () => void;
  blocking?: boolean;
};

export function ActionForm({ children, changesSession = false, onSettled, blocking = true, ...props }: ActionFormProps) {
  const submitting = useRef(false);
  const unlockSubmission = useCallback(() => {
    submitting.current = false;
  }, []);

  return (
    <form
      {...props}
      onSubmitCapture={(event) => {
        if (submitting.current) {
          event.preventDefault();
          return;
        }
        submitting.current = true;
        if (changesSession) broadcastSessionChange();
      }}
    >
      {children}
      <ActionStatus onIdle={unlockSubmission} onSettled={onSettled} blocking={blocking} />
    </form>
  );
}
