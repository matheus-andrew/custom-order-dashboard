import { AppShell } from "@/components/app-shell/app-shell";

export const dynamic = "force-dynamic";

export default function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppShell>{children}</AppShell>;
}
