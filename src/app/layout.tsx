import type { Metadata } from "next";
import { PendingOverlayProvider } from "@/components/pending-overlay";
import "./globals.css";

export const metadata: Metadata = {
  title: "Project Ledger",
  description:
    "Cashflow dan costing berbasis proyek untuk fashion designer, tailor, dan atelier.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <PendingOverlayProvider>{children}</PendingOverlayProvider>
      </body>
    </html>
  );
}
