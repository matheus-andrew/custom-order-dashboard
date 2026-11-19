"use client";

import { useCallback, useLayoutEffect, useRef } from "react";
import type { ComponentPropsWithoutRef } from "react";
import { useFormStatus } from "react-dom";
import { usePendingOverlay } from "@/components/pending-overlay";

function ActionStatus({ onIdle }: { onIdle: () => void }) {
  const { pending } = useFormStatus();
  usePendingOverlay(pending);

  useLayoutEffect(() => {
    if (!pending) onIdle();
  }, [pending, onIdle]);

  return null;
}

type ActionFormProps = Omit<ComponentPropsWithoutRef<"form">, "action" | "onSubmit" | "onSubmitCapture"> & {
  action: (formData: FormData) => void | Promise<void>;
};

export function ActionForm({ children, ...props }: ActionFormProps) {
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
      }}
    >
      {children}
      <ActionStatus onIdle={unlockSubmission} />
    </form>
  );
}
