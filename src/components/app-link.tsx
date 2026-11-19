"use client";

import NextLink, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
import { usePendingOverlay } from "@/components/pending-overlay";

function LinkStatus() {
  const { pending } = useLinkStatus();
  usePendingOverlay(pending);
  return null;
}

export default function AppLink({ children, ...props }: ComponentProps<typeof NextLink>) {
  return (
    <NextLink {...props}>
      {children}
      <LinkStatus />
    </NextLink>
  );
}
