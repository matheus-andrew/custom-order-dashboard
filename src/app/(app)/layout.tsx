import { AppShell } from "@/components/app-shell/app-shell";
import { SessionResourceProvider } from "@/components/session-resource-provider";
import { getCurrentBusinessAccess } from "@/lib/business-context";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const access = await getCurrentBusinessAccess();
  if ("redirectTo" in access) redirect(access.redirectTo);
  const { business, ledger } = access;
  const { data: { user } } = await ledger.auth.getUser();
  const scope = `${user.id}:${business.id}`;

  return (
    <SessionResourceProvider key={`${scope}:${business.role}`} scope={scope} role={business.role}>
      <AppShell businessName={business.name} businessPhoto={business.photo} role={business.role} userName={business.userName}>
        {children}
      </AppShell>
    </SessionResourceProvider>
  );
}
