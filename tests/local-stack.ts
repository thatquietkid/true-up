// Stands in for Supabase on this computer: the real migrations on an in-process Postgres, behind the same
// HTTP paths supabase-js uses. Data is lost when it stops. Run it with `npm run local`.
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

type LocalUser = { id: string; email: string; password: string; app_metadata: Record<string, unknown>; user_metadata: Record<string, unknown> };

/** Made-up accounts that exist only in this local stand-in. */
export const LOCAL_STAFF = [
  { email: "riya@local.test", password: "local-only", name: "Riya (Article)", role: "article" },
  { email: "amit@local.test", password: "local-only", name: "Amit (Senior)", role: "senior" },
];

/** The parts of Supabase Auth that signing in, renewing and signing out use. */
function localAuth() {
  const auth = {
    users: [] as LocalUser[],
    sessions: new Map<string, string>(),
    tokenSeconds: 3600,
    down: false,
    requests: 0,
    reset() {
      auth.users = LOCAL_STAFF.map((s) => ({ id: randomUUID(), email: s.email, password: s.password, app_metadata: { staff_name: s.name, staff_role: s.role }, user_metadata: {} }));
      auth.sessions.clear();
      auth.tokenSeconds = 3600;
      auth.down = false;
    },
    handle(method: string, url: URL, bearer: string, body: Record<string, string>): [number, unknown] {
      auth.requests++;
      if (auth.down) return [503, { message: "down" }];
      const shown = ({ password: _, ...u }: LocalUser) => ({ ...u, aud: "authenticated", role: "authenticated", created_at: "2026-12-19T00:00:00Z" });
      const open = (user: LocalUser): [number, unknown] => {
        const exp = Math.floor(Date.now() / 1000) + auth.tokenSeconds;
        const part = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
        const access = `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: user.id, exp, jti: randomUUID() })}.${part("local")}`;
        const refresh = randomUUID();
        auth.sessions.set(access, user.id).set(refresh, user.id);
        return [200, { access_token: access, refresh_token: refresh, token_type: "bearer", expires_in: auth.tokenSeconds, expires_at: exp, user: shown(user) }];
      };
      const bySession = (token: string) => auth.users.find((u) => u.id === auth.sessions.get(token));
      if (url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "password") {
        const user = auth.users.find((u) => u.email === body.email && u.password === body.password);
        return user ? open(user) : [400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" }];
      }
      if (url.pathname === "/auth/v1/token") {
        const user = bySession(body.refresh_token);
        return user ? open(user) : [400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" }];
      }
      const user = bySession(bearer);
      if (url.pathname === "/auth/v1/logout" && method === "POST") { auth.sessions.delete(bearer); return [204, null]; }
      if (url.pathname === "/auth/v1/user" && user) return [200, shown(user)];
      return [403, { code: 403, error_code: "bad_jwt", msg: "invalid JWT" }];
    },
  };
  auth.reset();
  return auth;
}

export async function startDb(key: string) {
  const pg = new PGlite({ extensions: { pgcrypto } });
  // The few things Supabase provides that the migrations expect.
  await pg.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema extensions; create schema storage;
    grant usage on schema public, extensions, storage to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
    create table storage.objects (bucket_id text, name text, primary key (bucket_id, name));
    alter table storage.objects enable row level security;
    grant all on storage.objects to anon, authenticated;
  `);
  const dir = new URL("../supabase/migrations/", import.meta.url);
  for (const file of readdirSync(dir).sort()) await pg.exec(readFileSync(new URL(file, dir), "utf8"));
  await pg.query("insert into tu_secret (secret) values ($1)", [key]);
  return pg;
}

/** Runs one statement the way Supabase does: as anon, with the request headers visible to row level security. */
export async function queryAsAnon<T>(pg: PGlite, headers: Record<string, unknown>, sql: string, params: unknown[]): Promise<T[]> {
  return pg.transaction(async (tx) => {
    await tx.query("select set_config('request.headers', $1, true)", [JSON.stringify(headers)]);
    await tx.exec("set local role anon");
    return (await tx.query<T>(sql, params)).rows;
  });
}

export function rpc<T>(pg: PGlite, headers: Record<string, unknown>, fn: string, args: Record<string, unknown>) {
  const names = Object.keys(args);
  if (![fn, ...names].every((n) => /^\w+$/.test(n))) throw new Error("Bad name");
  const params = names.map((n, i) => `${n} => $${i + 1}`).join(", ");
  return queryAsAnon<{ r: T }>(pg, headers, `select ${fn}(${params}) as r`, Object.values(args)).then((rows) => rows[0]!.r);
}

export async function startLocalSupabase(key: string, port = 0) {
  const pg = await startDb(key);
  const stored = new Map<string, Buffer>();
  const auth = localAuth();
  const http = createServer(async (req, res) => {
    const reply = (status: number, body: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    try {
      const address = new URL(req.url!, "http://local");
      const path = decodeURIComponent(address.pathname);
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const body = Buffer.concat(chunks);

      if (path.startsWith("/auth/v1/")) {
        const [status, answer] = auth.handle(req.method!, address, (req.headers.authorization ?? "").replace("Bearer ", ""), JSON.parse(body.toString() || "{}"));
        return status === 204 ? res.writeHead(204).end() : reply(status, answer);
      }

      const fn = path.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1];
      if (fn) return reply(200, (await rpc(pg, req.headers, fn, JSON.parse(body.toString() || "{}"))) ?? null);

      const [, bucket, name] = path.match(/^\/storage\/v1\/object\/([^/]+)\/(.+)$/) ?? [];
      if (bucket && name && req.method === "POST") {
        await queryAsAnon(pg, req.headers, "insert into storage.objects (bucket_id, name) values ($1, $2)", [bucket, name]);
        stored.set(`${bucket}/${name}`, body);
        return reply(200, { Id: name, Key: `${bucket}/${name}` });
      }
      if (bucket && name) {
        const rows = await queryAsAnon(pg, req.headers, "select 1 from storage.objects where bucket_id = $1 and name = $2", [bucket, name]);
        return rows.length ? res.writeHead(200).end(stored.get(`${bucket}/${name}`)) : reply(404, { message: "Object not found" });
      }
      reply(404, { message: "Not found" });
    } catch (error) {
      const { code, message } = error as { code?: string; message: string };
      reply(400, { code, message });
    }
  });
  await new Promise<void>((done) => http.listen(port, "127.0.0.1", done));
  const url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  return { pg, url, auth, stop: async () => { http.closeAllConnections(); http.close(); await pg.close(); } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { url } = await startLocalSupabase("local-only", 54329);
  console.log(`Local database ready. Put this in .env.local:\n\nSUPABASE_URL=${url}\nSUPABASE_ANON_KEY=local\nTRUEUP_DB_KEY=local-only\nAPP_URL=https://true-up.example\nFIRM_NAME=Demo & Co\nFIRM_CONTACT=privacy@demo.example`);
  console.log(`\nStaff logins, local only:\n${LOCAL_STAFF.map((s) => `${s.email} / ${s.password}  (${s.role})`).join("\n")}`);
}
