import { AppShell } from "@/components/app-shell/app-shell";
import { requireCurrentBusiness } from "@/lib/business-context";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const business = await requireCurrentBusiness();

  return (
    <AppShell businessName={business.name} role={business.role}>
      {children}
    </AppShell>
  );
}
