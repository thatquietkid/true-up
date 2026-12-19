// Stands in for Supabase on this computer: the real migrations on an in-process Postgres, behind the same
// HTTP paths supabase-js uses. Data is lost when it stops. Run it with `npm run local`.
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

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
  const http = createServer(async (req, res) => {
    const reply = (status: number, body: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    try {
      const path = decodeURIComponent(new URL(req.url!, "http://local").pathname);
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const body = Buffer.concat(chunks);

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
  return { pg, url, stop: async () => { http.closeAllConnections(); http.close(); await pg.close(); } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { url } = await startLocalSupabase("local-only", 54329);
  console.log(`Local database ready. Put this in .env.local:\n\nSUPABASE_URL=${url}\nSUPABASE_ANON_KEY=local\nTRUEUP_DB_KEY=local-only\nAPP_URL=https://true-up.example`);
}
