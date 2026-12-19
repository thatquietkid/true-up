import { server } from "../../../server";

export const dynamic = "force-dynamic";

/** Confirms the database is reachable and accepts our key. Returns no data. */
export async function GET() {
  try {
    if (!(await server().db.call<boolean>("tu_check"))) throw new Error("The database rejected TRUEUP_DB_KEY");
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
