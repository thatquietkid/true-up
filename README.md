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
| `src/server` | Engagement and review services. Staff pages read through `staffServer()`. |
| `src/app/actions.ts` | Server actions for the screens. Each returns `{ ok, data }` or `{ ok: false, code, message }`. |
| `src/checks/index.ts` | Connects the checks engine in `backend/`. See [docs/CONTRACTS.md](docs/CONTRACTS.md). |
| `src/server/demo.ts` | The demo firm: 7 made-up clients across every status. |

A file moves Waiting on client, Ready to start, In prep, In review, Approved. It becomes ready by itself when every required document passes and the GSTR-2B match has run. A document with a warning waits for staff to confirm it. Uploads close when prep starts. Open exceptions block review, and the person who sent a file for review cannot approve it.

Run it on your computer, no Supabase or Docker needed: `npm install`, then `npm run local` starts a throwaway database and prints the settings for `.env.local`. In a second terminal, `npm run seed` adds the demo firm and `npm run dev` starts the app. `GET /api/health` confirms the app can reach the database and that its key is accepted.

Work test-first: write the test, see it fail, then write the code. `npm test` runs the real migrations on an in-process Postgres. `npm run test:checks` runs the checks engine's own tests.

For a hosted database, apply `supabase/migrations`, then set the server key once: `insert into public.tu_secret (secret) values ('<long random value>');`

## Screens and brand

| Address | Who | What |
|---|---|---|
| `/` | Anyone | Landing page. Its sample statement is checked by the real engine, and a test compares its story with the log True-up really writes. |
| `/sign-in`, `/today`, `/files/[id]` | Staff | Sign in, the Today board, and one client's file with its review. |
| `/upload/[token]` | Clients | Privacy notice, then the list of documents to send. Built for phones. |

**The idea:** a pangolin's armour only works with every scale in place, and so does a client file. Each document is a scale: dark when it is in, yellow when staff need to look, red when it needs fixing, a red dashed outline when it is missing. `src/brand/pangolin.ts` draws the animal as text.

**Colours** are in `src/app/globals.css` and come from chopda pujan, when Indian businesses mark new account books with turmeric and vermilion. Use the names, not hex values.

| Name | Colour | For |
|---|---|---|
| `haldi` | Turmeric `#F2B705` | The ground everything stands on |
| `kumkum` | Vermilion `#B3202A` | Missing or wrong. Never decoration |
| `neem` | Leaf green `#1F6B45` | Complete |
| `kajal` | Lampblack `#1C2018` | Words, main buttons, and every document that is in |
| `chuna` | Limewash `#F6F8F2` | Words on lampblack |

`haldi-pale` is for second buttons and documents staff need to look at. Use `kumkum-ink` and `neem-ink` for text, because the plain shades are too light to read on turmeric.

**Type:** Anek Latin, wide and bold, for headings. Mukta for everything else. Both are by Ek Type and have Devanagari partners for Hindi.

**Glass:** buttons, tabs, dialogs and small cards come from [Liquid Glass UI](https://liquidglass.onemorethink.dev). Do not edit `src/components/liquid-glass`. When one glass button replaces another in the same place, give the group a `key`, or the glass keeps its old colour.

## Privacy consent

A client must accept a privacy notice before their first upload. The wording is in `src/server/privacy.ts`, written to cover the DPDP Rules 2025. **Have a lawyer read it before using real client data.**

- For the upload page: `clientPage(token)` returns `notice` and `consent.given`. While that is false, show the notice, ask for the person's name, and call `giveConsent(token, { person, noticeVersion: notice.version })`. Do not tick or fill in anything for them. Always show a way to withdraw, which calls `withdrawConsent(token)`.
- One consent covers all of a client's files. Changing the wording, `FIRM_NAME` or `FIRM_CONTACT` asks everyone again.
- Each answer is saved with the name, the time and the exact wording, and cannot be edited.
- After a withdrawal, uploads stop and the Today board shows `consent: "withdrawn"`. **True-up does not delete the files. The firm must do that**, keeping only what the law requires.
- Documents uploaded by staff do not need consent in True-up.

Not built yet: the notice in Hindi and other Indian languages, which the Act requires offering.

## Staff logins

Staff sign in with an email and password held by Supabase Auth. An article prepares files; only a senior can approve one or send it back. Names in the activity log come from the login, never from the request. Clients need no login, only their link.

To add someone: in the Supabase dashboard, open Authentication, then Users, and choose Add user. Then run this in the SQL editor with their details. Until you do, their account is refused.

```sql
update auth.users
set raw_app_meta_data = raw_app_meta_data || '{"staff_name": "Riya (Article)", "staff_role": "article"}'
where email = 'riya@example.com';
```

`staff_role` is `article` or `senior`. Give each person a different name, because the same name cannot both prepare and approve a file. To remove someone, delete the user or run `raw_app_meta_data - 'staff_role'`. It takes effect on their next click.

In code:
- Staff pages get their data from `staffServer()` in `src/app/session.ts`. It throws `signed_out` or `forbidden`, so a page cannot load without a login. Do not use `server()` in a staff page.
- New staff actions go through `asStaff()` in `src/app/actions.ts`. A test fails if one does not.
- `npm run local` prints two logins that exist only on your computer.
