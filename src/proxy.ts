import { NextResponse, type NextRequest } from "next/server";
import { authClient } from "./server/staff";

/**
 * Renews a staff session that is about to run out, because pages cannot set cookies themselves.
 * This does not protect anything. Pages are protected by staffServer() and actions by their own check.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) return response;

  const { auth } = authClient({
    getAll: () => request.cookies.getAll(),
    setAll(changes, headers) {
      for (const { name, value } of changes) request.cookies.set(name, value);
      response = NextResponse.next({ request });
      for (const { name, value, options } of changes) response.cookies.set(name, value, options);
      for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
    },
  });
  await auth.getSession();
  return response;
}

// Client upload links and static files never carry a staff session.
export const config = { matcher: ["/((?!_next/|upload/|api/health|favicon.ico).*)"] };
