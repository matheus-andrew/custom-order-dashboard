import "server-only";

import { Pool, types, type PoolClient } from "pg";

let pool: Pool | undefined;

function getPool() {
  const connectionString = process.env.LEDGER_DATABASE_URL;
  if (!connectionString) {
    throw new Error("Set LEDGER_DATABASE_URL to the restricted pooled Neon connection.");
  }
  return (pool ??= new Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 10_000,
    types: {
      getTypeParser(oid, format) {
        if (format !== "binary" && oid === 1700) return Number;
        if (format !== "binary" && [1082, 1114, 1184].includes(oid)) return (value: string) => value;
        return types.getTypeParser(oid, format);
      },
    },
  }));
}

export async function withProfileTransaction<T>(
  profileId: string,
  work: (database: PoolClient) => Promise<T>,
): Promise<T> {
  const database = await getPool().connect();
  let discard = false;
  try {
    await database.query("begin");
    await database.query("select set_config('ledger.profile_id', $1, true)", [profileId]);
    const result = await work(database);
    await database.query("commit");
    return result;
  } catch (error) {
    try {
      await database.query("rollback");
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    database.release(discard);
  }
}
