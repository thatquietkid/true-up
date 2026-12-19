import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { z } from "zod";
import { AppError } from "./errors";
import type { Move } from "./review";
import { env } from "./supabase";

export type Staff = { id: string; email: string; name: string; role: "article" | "senior" };

const NOT_STAFF = "This account is not set up as staff. Ask your firm's partner to add you.";
const UNAVAILABLE = "Sign-in is not available right now. Please try again.";

// Only an administrator can write app_metadata. user_metadata can be edited by the person, so it is never trusted.
const staffFields = z.object({ staff_name: z.string().trim().min(1).max(80), staff_role: z.enum(["article", "senior"]) });

function toStaff(user: User): Staff {
  const fields = staffFields.safeParse(user.app_metadata);
  if (!fields.success) throw new AppError("forbidden", NOT_STAFF);
  return { id: user.id, email: user.email ?? "", name: fields.data.staff_name, role: fields.data.staff_role };
}

/** A 4xx answer means the login itself was refused. Anything else means we could not find out. */
const wasRefused = (error: { status?: number }) => error.status !== undefined && error.status >= 400 && error.status < 500 && error.status !== 429;

export function authClient(cookies: CookieMethodsServer) {
  return createServerClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    cookies,
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" },
  });
}

export function staffSession(cookies: CookieMethodsServer & Required<Pick<CookieMethodsServer, "setAll">>) {
  const { auth } = authClient(cookies);

  async function signOut() {
    await auth.signOut({ scope: "local" });
    // Also when the login service cannot be reached: this browser must end up signed out.
    const left = ((await cookies.getAll()) ?? []).filter((c) => c.name.startsWith("sb-"));
    await cookies.setAll(left.map((c) => ({ name: c.name, value: "", options: { path: "/", maxAge: 0 } })), {});
  }

  return {
    signOut,

    async signIn(email: string, password: string): Promise<Staff> {
      const { data, error } = await auth.signInWithPassword({ email, password });
      if (error?.status === 429) throw new AppError("unavailable", "Too many attempts. Wait a minute and try again.", { cause: error });
      if (error && wasRefused(error)) throw new AppError("signed_out", "That email or password is not right");
      if (error) throw new AppError("unavailable", UNAVAILABLE, { cause: error });
      try {
        return toStaff(data.user);
      } catch (notStaff) {
        await signOut();
        throw notStaff;
      }
    },

    /** Asks Supabase every time, so removing someone's role or account takes effect at once. */
    async current(): Promise<Staff> {
      const { data, error } = await auth.getUser();
      if (error && !wasRefused(error)) throw new AppError("unavailable", UNAVAILABLE, { cause: error });
      if (error) throw new AppError("signed_out", "Please sign in");
      return toStaff(data.user);
    },
  };
}

/** Articles prepare files. Only a senior decides on a review. */
export function assertMayMove(staff: Staff, action: Move["action"]) {
  if ((action === "approve" || action === "send_back") && staff.role !== "senior") {
    throw new AppError("forbidden", "Only a senior can approve a file or send it back");
  }
}
