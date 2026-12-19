// Adds the demo firm to the database named in .env.local. Refuses if that database already has clients.
import { checks } from "../src/checks";
import { seedDemo } from "../src/server/demo";
import { engagementService } from "../src/server/engagement";
import { reviewService } from "../src/server/review";
import { connect, settings } from "../src/server/supabase";

async function main() {
  const { db, files } = connect();
  if (!(await db.call<boolean>("tu_check"))) throw new Error("The database rejected TRUEUP_DB_KEY");
  const engagements = engagementService({ db, files, checks, appUrl: () => settings().appUrl, firm: () => settings().firm });
  await seedDemo({ engagements, review: reviewService({ db }) });
  for (const [status, rows] of Object.entries(await engagements.today())) {
    for (const r of rows) console.log(`${status.padEnd(10)} ${r.client_name.padEnd(18)} ${r.items_ok}/${r.items_total} documents, ${r.open_exceptions} to review`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
