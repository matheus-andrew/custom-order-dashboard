import { appendFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import pg from "pg";

const [envFile] = process.argv.slice(2);
const url = new URL(process.env.DATABASE_URL_UNPOOLED);
if (!envFile || url.hostname !== process.env.LEDGER_MIGRATION_HOST) {
  throw new Error("Pass an env file and the explicitly identified migration host");
}
if (process.env.LEDGER_DATABASE_URL) throw new Error("Runtime credentials already exist");
url.searchParams.set("sslmode", "verify-full");
const login = "ledger_app_" + randomBytes(5).toString("hex");
const password = randomBytes(32).toString("hex");
const client = new pg.Client({ connectionString: url.href });
await client.connect();
try {
  await client.query("begin");
  await client.query(`create role ${login} login password '${password}' nosuperuser nocreatedb nocreaterole nobypassrls`);
  await client.query(`grant ledger_runtime to ${login}`);
  await client.query("commit");
  url.hostname = url.hostname.replace(".", "-pooler.");
  url.username = login;
  url.password = password;
  await appendFile(envFile, "\nLEDGER_DATABASE_URL=" + url.href + "\n");
  console.log("Restricted pooled runtime role provisioned.");
} catch (error) {
  await client.query("rollback").catch(() => undefined);
  console.error("Role provisioning failed:", error.code ?? error.name);
  process.exitCode = 1;
} finally {
  await client.end();
}
