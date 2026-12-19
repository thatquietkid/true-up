import { server } from "../../../server";
import { settings } from "../../../server/supabase";

export const dynamic = "force-dynamic";

/** Confirms every setting is present and the database accepts our key. Returns no data. */
export async function GET() {
  try {
    settings();
    if (!(await server().db.call<boolean>("tu_check"))) throw new Error("The database rejected TRUEUP_DB_KEY");
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
