import "server-only";
import { cookies } from "next/headers";
import { server } from "../server";
import { staffSession } from "../server/staff";

/** The signed-in person, read from this request's cookies. Create one per request. */
export async function session() {
  const store = await cookies();
  return staffSession({
    getAll: () => store.getAll(),
    setAll(changes) {
      try {
        for (const { name, value, options } of changes) store.set(name, value, options);
      } catch {
        // Pages cannot set cookies while rendering. src/proxy.ts has already renewed the session by then.
      }
    },
  });
}

/** For staff pages: throws AppError "signed_out" or "forbidden" unless a staff member is signed in. */
export async function staffServer() {
  const staff = await (await session()).current();
  return { staff, ...server() };
}
