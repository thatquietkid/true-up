import { createClient } from "@supabase/supabase-js";
import { AppError, fromDbError } from "./errors";
import type { Db, FileStore } from "./ports";

const BUCKET = "true-up-docs";

export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

/** Settings the services need besides the connection itself. Throws if one is missing. */
export const settings = () => ({ appUrl: env("APP_URL"), firm: { name: env("FIRM_NAME"), contact: env("FIRM_CONTACT") } });

export function connect(): { db: Db; files: FileStore } {
  const client = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { "x-true-up-key": env("TRUEUP_DB_KEY") } },
  });
  const bucket = client.storage.from(BUCKET);
  return {
    db: {
      async call<T>(fn: string, args: Record<string, unknown> = {}) {
        const { data, error } = await client.rpc(fn, args);
        if (error) throw fromDbError(error);
        return data as T;
      },
    },
    files: {
      async save(path, bytes, mimeType) {
        const { error } = await bucket.upload(path, bytes, { contentType: mimeType, upsert: false });
        if (error) throw new AppError("unavailable", "The file could not be saved. Please try again.", { cause: error });
      },
      async read(path) {
        const { data, error } = await bucket.download(path);
        if (error) throw new AppError("unavailable", "A saved file could not be opened. Please try again.", { cause: error });
        return new Uint8Array(await data.arrayBuffer());
      },
    },
  };
}
