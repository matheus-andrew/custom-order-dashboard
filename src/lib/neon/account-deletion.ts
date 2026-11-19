import "server-only";

import { redirect } from "next/navigation";
import { getNeonAuth } from "@/lib/neon/auth";
import { withProfileTransaction } from "@/lib/neon/database";
import { getLedgerAccess } from "@/lib/neon/server";

export type OwnedBusiness = { id: string; name: string };

function deletionConfig() {
  const key = process.env.LEDGER_ACCOUNT_DELETION_API_KEY;
  const project = process.env.LEDGER_ACCOUNT_DELETION_PROJECT_ID;
  const branch = process.env.NEON_BRANCH_ID;
  return key && project && branch ? { key, project, branch } : null;
}

export async function requireAccountDeletionAccess() {
  const access = await getLedgerAccess();
  if ("redirectTo" in access) redirect(access.redirectTo);
  return access.profileId;
}

export async function listBusinessesForAccountDeletion(): Promise<OwnedBusiness[] | null> {
  if (!deletionConfig()) return null;
  const profileId = await requireAccountDeletionAccess();
  return withProfileTransaction(profileId, async db => {
    const { rows } = await db.query<{ businesses: OwnedBusiness[] }>(
      "select ledger_private.owned_businesses_for_deletion() as businesses",
    );
    return rows[0].businesses;
  });
}

export async function deleteCurrentAccount(password: string, businesses: OwnedBusiness[]) {
  const config = deletionConfig();
  if (!config) return "unavailable";

  const profileId = await requireAccountDeletionAccess();
  const auth = getNeonAuth();
  const session = await auth.getSession({ query: { disableCookieCache: true } });
  const user = session.data?.user;
  if (!user) return "password";

  const signIn = await auth.signIn.email({ email: user.email, password });
  if (signIn.error || signIn.data?.user.id !== user.id) return "password";

  const request = await withProfileTransaction(profileId, async db => {
    const { rows } = await db.query<{ id: string | null }>(
      "select ledger_private.prepare_account_deletion($1::jsonb, $2) as id",
      [JSON.stringify(businesses), user.id],
    );
    return rows[0].id;
  });
  if (!request) return "changed";

  try {
    const url = new URL("https://console.neon.tech/api/v2/");
    const segments = [config.project, config.branch, user.id].map(encodeURIComponent);
    const endpoint = new URL(`projects/${segments[0]}/branches/${segments[1]}/auth/users/${segments[2]}`, url);
    const response = await fetch(endpoint, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${config.key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) console.warn("Account identity deletion needs reconciliation", { request, status: response.status });
  } catch {
    console.warn("Account identity deletion response unavailable", { request });
  }

  try {
    const done = await withProfileTransaction(profileId, async db => {
      const { rows } = await db.query<{ done: boolean }>(
        "select ledger_private.finish_account_deletion($1) as done", [request],
      );
      return rows[0].done;
    });
    if (done) return "done";
  } catch {
    console.warn("Account data deletion needs reconciliation", { request });
  }
  return "pending";
}
