"use client";

import { useFormStatus } from "react-dom";
import type { MouseEventHandler } from "react";

type PendingSubmitButtonProps = {
  children: React.ReactNode;
  className: string;
  pendingLabel: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
};

export function PendingSubmitButton({
  children,
  className,
  pendingLabel,
  onClick,
}: PendingSubmitButtonProps) {
  const { pending } = useFormStatus();

  return (
    <button className={className} disabled={pending} onClick={onClick} type="submit">
      {pending ? pendingLabel : children}
    </button>
  );
}
