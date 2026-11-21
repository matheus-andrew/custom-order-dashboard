"use client";

import NextLink, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";

function LinkStatus() {
  const { pending } = useLinkStatus();
  return pending ? <span className="link-pending"><span aria-hidden="true" className="link-pending-indicator" /><span className="visually-hidden" role="status">Memuat halaman…</span></span> : null;
}

export default function AppLink({ children, ...props }: ComponentProps<typeof NextLink>) {
  return (
    <NextLink {...props}>
      {children}
      <LinkStatus />
    </NextLink>
  );
}
