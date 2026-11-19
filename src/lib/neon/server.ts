import { cache } from "react";
import { redirect } from "next/navigation";
import { getNeonAuth } from "./auth";
import { withProfileTransaction } from "./database";
import { LedgerQuery, runLedgerFunction } from "./query";

type LedgerDenial = { redirectTo: string; status: 401 | 403 };

const getProfileAccess = cache(async (): Promise<{ profileId: string; userName: string | null } | LedgerDenial> => {
  const { data } = await getNeonAuth().getSession();
  const user = data?.user;
  if (!user) return { redirectTo: "/signin", status: 401 } as const;
  let profile: string | null;
  try {
    profile = await withProfileTransaction("", async (db) => {
      const { rows } = await db.query(
        "select ledger_private.resolve_profile($1, $2) as id",
        [user.id, user.emailVerified ? user.email : null],
      );
      return rows[0].id as string | null;
    });
  } catch (error) {
    if (error instanceof Error && error.message === "ACCOUNT_DELETION_PENDING") {
      return { redirectTo: "/signin?deletion=pending", status: 403 } as const;
    }
    throw error;
  }
  if (!profile) return { redirectTo: `/check-email?email=${encodeURIComponent(user.email)}`, status: 403 } as const;
  const name = user.name?.trim();
  return { profileId: profile, userName: name && name !== user.email ? name : null };
});

export async function getLedgerAccess() {
  const access = await getProfileAccess();
  if ("redirectTo" in access) return access;
  const profileId = access.profileId;
  return {
    ledger: {
      auth: { getUser: async () => ({ data: { user: { id: profileId } }, error: null }) },
      from: (table: string) => new LedgerQuery(profileId, table),
      rpc: (name: string, parameters: Record<string, unknown>) =>
        runLedgerFunction(profileId, name, parameters),
    },
    profileId,
    userName: access.userName,
  };
}

export async function createClient() {
  const access = await getLedgerAccess();
  if ("redirectTo" in access) redirect(access.redirectTo);
  return access.ledger;
}
