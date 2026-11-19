import "server-only";
import { withProfileTransaction } from "@/lib/neon/database";

export async function readPicOptions(profileId: string, businessId: string): Promise<string[]> {
  return withProfileTransaction(profileId, async (db) => {
    const { rows } = await db.query<{ pic: string }>(`
      select pic
      from (
        select assigned_role as pic from public.project_tasks where business_id = $1
        union
        select assigned_role as pic from public.project_timeline_entries where business_id = $1
        union
        select atelier_owner as pic from public.projects where business_id = $1
      ) as options
      where pic is not null and btrim(pic) <> ''
    `, [businessId]);
    return rows.map(({ pic }) => pic).sort();
  });
}
