import pg from "pg";

const [requestId] = process.argv.slice(2);
const connectionString = process.env.LEDGER_MIGRATION_URL;
const host = process.env.LEDGER_MIGRATION_HOST;
if (!requestId || !connectionString || !host || new URL(connectionString).hostname !== host || host.includes("-pooler")) {
  throw new Error("Pass the request ID and set the matching direct database URL and expected host.");
}

const database = new pg.Client({ connectionString });
await database.connect();
try {
  const { rows: [request] } = await database.query(
    "select provider_id from ledger_private.account_deletions where id = $1", [requestId],
  );
  if (!request) {
    console.log("No pending request with this ID.");
  } else {
    const { rows: [{ done }] } = await database.query(
      "select ledger_private.finish_account_deletion($1) as done", [requestId],
    );
    if (done) {
      console.log("Account deletion completed.");
    } else {
      console.log("The identity still exists. Verify the matching Neon Auth branch and retry identity deletion before rerunning this command.");
      console.log("Neon Auth user ID for this confirmed request:", request.provider_id);
      process.exitCode = 2;
    }
  }
} finally {
  await database.end();
}
