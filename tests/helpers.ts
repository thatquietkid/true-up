import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import type { ChecksEngine, CheckResult, Exception } from "../src/contracts";
import { engagementService } from "../src/server/engagement";
import { fromDbError } from "../src/server/errors";
import type { Db, FileStore } from "../src/server/ports";
import { reviewService } from "../src/server/review";
import { buildNudge } from "../backend";
import { rpc, startDb } from "./local-stack";

export const KEY = "test-key";

/** The same calls supabase-js makes, without HTTP. */
export function dbAs(pg: PGlite, key: string | null): Db {
  return {
    async call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
      try {
        return await rpc<T>(pg, key ? { "x-true-up-key": key } : {}, fn, args);
      } catch (error) {
        throw fromDbError(error as Error);
      }
    },
  };
}

export async function setup() {
  const pg = await startDb(KEY);
  const db = dbAs(pg, KEY);
  const stored = new Map<string, Uint8Array>();
  const files: FileStore = {
    async save(path, bytes) { stored.set(path, bytes); },
    async read(path) { return stored.get(path)!; },
  };
  // A file containing "bad" fails its check and one containing "odd" gets a warning. `differences` is what reconcile finds next.
  const state = { differences: [] as Exception[], reconcileError: null as Error | null, seen: [] as unknown[] };
  const checks: ChecksEngine = {
    checkFile(file, period): CheckResult[] {
      state.seen.push({ kind: file.kind, period });
      if (new TextDecoder().decode(file.bytes).includes("bad")) {
        return [{ check: "bank_coverage", status: "fail", message: "Please add 23 to 30 Nov.", details: { internal: 1 } }];
      }
      if (new TextDecoder().decode(file.bytes).includes("odd")) return [{ check: "totals", status: "warn", message: "Totals look high." }];
      return [{ check: "ok", status: "pass", message: "Looks good." }];
    },
    reconcile() {
      if (state.reconcileError) throw state.reconcileError;
      return state.differences;
    },
    buildNudge,
  };
  // 20:00 UTC on the 18th is already the 19th in India.
  const engagements = engagementService({ db, files, checks, appUrl: () => "https://true-up.test", now: () => new Date("2026-12-18T20:00:00Z") });
  return { pg, db, stored, state, engagements, review: reviewService({ db }) };
}

export type Ctx = Awaited<ReturnType<typeof setup>>;
export const csv = (body: string, name = "file.csv") => ({ name, mimeType: "text/csv", bytes: new TextEncoder().encode(body) });
/** One of Shourya's sample files, as an upload. */
export const sample = (path: string) => ({
  name: path.split("/").pop()!,
  mimeType: "text/csv",
  bytes: new Uint8Array(readFileSync(new URL(`../backend/samples/${path}`, import.meta.url))),
});
export const diff = (note: string, amount = 1000): Exception => ({ source: "gstr2b", severity: "med", amount, status: "open", note });

let n = 0;
export async function openFile(c: Ctx, over = {}) {
  const client = await c.engagements.createClient({ name: `Client ${++n}` });
  return c.engagements.open({ clientId: client.id, template: "gst_monthly", period: "2026-11", assignee: "Riya", reviewer: "Amit", actor: "Amit", ...over });
}

export async function readyFile(c: Ctx, differences: Exception[] = []) {
  c.state.differences = differences;
  const e = await openFile(c);
  for (const key of ["sales_register", "purchase_register", "bank_statement"]) await c.engagements.uploadFromClient(e.token, key, csv("good " + key));
  return c.engagements.uploadFromFirm(e.id, "gstr2b", csv("good 2b"), "Riya");
}
