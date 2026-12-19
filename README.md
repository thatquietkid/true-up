# True-up

True-up checks that a client's documents are complete and correct before anyone in an accounting firm starts work on the file. Clients upload from a phone link with no login and get an instant plain-words answer, for example "Your statement covers 1 to 22 Nov, please add 23 to 30 Nov." Staff see a Today board of files that are ready to start. Nothing is filed or signed automatically.

Built for the Road to YC hackathon (Dec 2026). Team: Nitin Chauhan and Shourya Gupta.

## Who owns what

| | Nitin: workflow side | Shourya: checks side |
|---|---|---|
| Modules | Database schema and security, Engagement, Review and activity log | Checks engine, Reconciliation (GSTR-2B match), Nudge message builder |
| Screens | Today board, Review screen | Client upload page |
| Platform | Deploy, demo firm with 7 clients, pitch | Sample files that break the checks on purpose |

The two sides meet only at two functions. See [docs/CONTRACTS.md](docs/CONTRACTS.md).

Shourya's task list is in [docs/SHOURYA_BRIEF.md](docs/SHOURYA_BRIEF.md).

## Stack

Next.js (App Router, server actions) on Vercel. Supabase Postgres and Storage in Mumbai. The browser never talks to the database directly: the server holds the key and row level security checks it.

## Working agreement

- Each person works on their own branch, for example `shourya/checks` and `nitin/workflow`.
- Open a pull request into `main`. The other person reviews it quickly, within minutes, not hours.
- Do not change the shapes in `docs/CONTRACTS.md` without telling the other person first.
- Last 30 to 45 minutes: join the pieces and test the full flow from upload to approval.

## Workflow backend

| Where | What |
|---|---|
| `supabase/migrations` | Tables, row level security, and one `tu_` function per action. Status rules live here. |
| `src/server` | Engagement and review services. Pages read through `server()`. |
| `src/app/actions.ts` | Server actions for the screens. Each returns `{ ok, data }` or `{ ok: false, code, message }`. |
| `src/checks/index.ts` | Connects the checks engine in `backend/`. See [docs/CONTRACTS.md](docs/CONTRACTS.md). |
| `src/server/demo.ts` | The demo firm: 7 made-up clients across every status. |

A file moves Waiting on client, Ready to start, In prep, In review, Approved. It becomes ready by itself when every required document passes and the GSTR-2B match has run. A document with a warning waits for staff to confirm it. Uploads close when prep starts. Open exceptions block review, and the person who sent a file for review cannot approve it.

Run it on your computer, no Supabase or Docker needed: `npm install`, then `npm run local` starts a throwaway database and prints the settings for `.env.local`. In a second terminal, `npm run seed` adds the demo firm and `npm run dev` starts the app. `GET /api/health` confirms the app can reach the database and that its key is accepted.

Work test-first: write the test, see it fail, then write the code. `npm test` runs the real migrations on an in-process Postgres. `npm run test:checks` runs the checks engine's own tests.

For a hosted database, apply `supabase/migrations`, then set the server key once: `insert into public.tu_secret (secret) values ('<long random value>');`

**Not safe for real client data yet:** there are no staff logins, so staff names are taken on trust.
