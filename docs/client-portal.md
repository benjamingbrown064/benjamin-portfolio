# Client portal: stage 1 build plan

30 December 2026. Agreed with Ben. The wider plan (all four stages) is the PDF in deliverables/client-area-plan-2026-12-30.
Change from that plan: two-way messages, colleagues and roles move from stage 2 into stage 1. Invoices stay in stage 2.

## What it must do

1. Ben signs in to the studio and updates everything for every client: project, dates, scores, weekly update, files, requests, people.
2. A client signs in and sees only their own company's things.
3. Ben and each client talk in message threads that both sides can start, reply to and close.
4. Nothing reaches a client until Ben publishes it. Messages are the exception: they send at once.

## Who can do what

| | Ben | Client owner | Client team member | Client finance |
|---|---|---|---|---|
| See other clients | Yes | No | No | No |
| Project, scores, updates, files | Edit and publish | See | See | No |
| Send files | Yes | Yes | Yes | In billing messages |
| Project messages | Yes | Yes | Yes | No |
| Billing messages (invoices in stage 2) | Yes | Yes | No | Yes |
| Tick off "Needs you" | Yes | Yes | Yes | No |
| See who has access | Everyone | Own company | Only themselves | Only themselves |
| Invite, remove, change a role | Yes | Asks Ben | No | No |
| Drafts and private notes | Yes | Never | Never | Never |

Ben controls every invitation in stage 1. Letting an owner invite colleagues can follow once the pilot has settled.

## Messages

- A thread has a subject, a topic (project or billing) and a state: waiting on Ben, waiting on the client, closed. A reply reopens it.
- Each message shows who wrote it and when. The database fills in the name, so it cannot be faked. Messages cannot be edited or deleted.
- Files can be attached. Unread threads are marked for both sides, and the studio's Today page lists every thread waiting on Ben.
- The other side gets an email: "You have a new message", a link, and no message text. Several messages within 10 minutes make one email.
- 60 messages an hour per person. All text is shown as plain text.

## Signing in

- Invited people only. Public sign-up is switched off in Supabase.
- A six-digit code by email: works once, for 10 minutes, 5 wrong tries, 3 codes an hour per address, 10 an hour per connection.
- The page says the same thing whether or not an address has access.
- "Keep me signed in": 30 days for clients. Otherwise until the browser closes. Ben: 12 hours.
- Ben needs a second step, an authenticator app. The database gives him nothing until it is passed. Two authenticators are set up, so losing a phone does not lock him out; the last resort is resetting it from the Supabase dashboard.
- Sign-in tokens sit in HttpOnly, Secure, SameSite cookies that page scripts cannot read.

## Security: how each risk is handled

| Risk | What stops it |
|---|---|
| A client sees another's data | The database checks every row against the signed-in person. Pages read as that person, never with the all-powerful server key |
| A mistake in a page | Same check: the database refuses even if the page asks |
| Someone changes an address or ID | They get "not found", the same as for something that does not exist |
| A person leaves a client | Access is looked up on every request, so removal works at once |
| Someone promotes themselves | Clients cannot write to any table. They can only call five checked actions |
| Drafts or private notes leak | Kept in separate tables only Ben can read |
| Ben's email is broken into | The second step still blocks it |
| Guessing codes | Limits above, plus the existing bot check |
| Harmful files | Short list of types, contents checked against the type, 50 MB, always downloaded and never opened as a page, hidden until checked. A virus scanner must be connected before the first real client |
| A file link is passed on | Links last one minute |
| Harmful text in a message | Shown as plain text; a strict content policy on /client and /studio blocks added scripts |
| Another site sends actions as you | Same-site cookies plus the origin check the forms already use |
| Pages kept in shared caches | "no-store" on every page and reply |
| Not knowing what happened | A record of access, publishing, files and messages that cannot be edited or deleted. It holds no message text |
| Private details in error reports | Sentry gets IDs only |

No system can promise it will never have a security problem. This one is built so that one mistake does not expose a client. Before a real client uses it, an independent reviewer should try to break in.

The only code allowed to use the all-powerful key: sending sign-in codes, creating and removing people, and making file links after the database has said yes. It lives in one file, and a test fails if anything else in the portal uses it.

## Files

50 MB each, five at a time: PDF, Word, Excel, PowerPoint, CSV, text, PNG, JPG, WebP, MP4, MOV. Longer films go in as a link. The browser sends the file straight to private storage; the server then checks it and marks it ready.

## Emails

Sign-in code, invitation, new message, weekly update published, something needed from you. All use the calculator email's design. None carry private details. Ben gets: new message, new file, something ticked off.

## States every screen needs

New client with nothing yet, project paused, project finished, nothing waiting, signed out while working (typed text is kept), no access, something went wrong.

## Keeping and deleting

Client data stays while the work lasts and two years after. The nightly clean-up must skip active clients. Ben can export or delete a client on request. Supabase keeps daily backups of the database. They do not cover stored files, so files need their own copy before real use.

## Order of building

1. Database, permissions and break-in tests. **Done on the test project, 30 December: 9 of 9 pass.** (`supabase/migrations/20261230_0017_client_portal.sql`, `tests/portal/isolation.mjs`)
2. Sign-in by code, Ben's second step, sessions, sign out everywhere. **Built 30 December (test project).**
3. Studio: today, client page, publish, people, new client. **Built.**
4. Client area: overview, progress, files, messages. **Built.**
5. Files and emails. **Built; virus scanner not connected.**
6. Every test above, in Chrome and Safari's engine, desktop and phone, light and dark. **Done locally against the test project.** Then Ben tries it on a private preview.

## Stage 1 as built (30 December, branch `client-portal`, test project only)

**Where things are.** `src/lib/portal/`: `rest.ts` reads and writes as the signed-in person (their token plus the anon
key); `service.ts` is the one file with the server key (sign-in codes and limits, making and removing sign-ins, the file
check and one-minute links, the record of downloads and sign-ins, taking due emails); `session.ts` cookies; `api.ts`
every action; `client-view.ts`, `studio-view.ts`, `login-view.ts` the pages (the sample's markup); `mail.ts` the emails.
Routes: `src/app/login`, `src/app/login/two-step`, `src/app/client/[[...path]]`, `src/app/studio/[[...path]]`,
`src/app/api/portal/[...path]`. Browser script and the few extra styles: `public/portal/js/portal.js`,
`public/portal/css/portal.css` (the sample's CSS, fonts and pictures moved to `public/portal/`). The sample pages and
their rewrites are gone. Database additions: `supabase/migrations/20261230_0018_client_portal_app.sql`.

**What the database adds in 0018.** Every check also asks whether the sign-in is still live (`cp_session_live`), so
signing out, signing out everywhere and removing someone work at once, not when the token runs out. `cp_me` (who am I),
`cp_touch` (last seen), `cp_reopen_thread`, `cp_file_start` and `cp_file_mine` (sending files), `cp_publish` (one atomic
publish of the draft, refused if the page is stale), `cp_new_client` (the template), the email queue with its triggers,
and the sign-in limits (`cp_login_try`, one decision at a time per address). Clients can now call ten checked actions,
not five: the five in 0017 plus `cp_me`, `cp_touch`, `cp_reopen_thread`, `cp_file_start`, `cp_file_mine`. They still
cannot write to any table.

**Settings.** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SITE_HASH_SALT` (16+ characters),
`RESEND_API_KEY`. The portal switches itself on only against the test project, or where `PORTAL_ENABLED=1`. Test
project only: `PORTAL_MAIL_ALLOW` (comma list: the only addresses mail may go to). Local only (refused on Vercel and
against any other project): `PORTAL_MAIL_CAPTURE=<folder>` writes mail to files instead of sending; `PORTAL_LOCAL_HTTP=1`
drops the Secure flag so Safari's engine keeps cookies on http://localhost. `PORTAL_BOT_CHECK=1` adds the site's bot
check to "Email me a code" (off until it is tried on a preview: see below). `CRON_SECRET` for `/api/portal/mail`.

**Sessions.** Cookies `__Host-bbp_at`, `__Host-bbp_rt` (Supabase's tokens) and `__Host-bbp_m` (signed by the server:
when the session must end). Staff 12 hours; a client who keeps the box ticked 30 days; otherwise a browser-session
cookie, which the server also ends after a day. A refresh shared by requests that arrive together; Supabase accepts
the old refresh token for 10 seconds across servers (tested).

**Ben's second step.** After the email code, /login/two-step: set up the first authenticator, pass it, then set up
the second. The studio opens only with two. /studio/security lists them and adds or removes one (never below two).

**Tests.** `tests/portal/isolation.mjs` (database, 9), `tests/portal/http.mjs` (the website, 14: rival clients in
every role, ID swapping, cross-client files, CSRF, harmful text, code guessing in parallel, reused codes, send limits,
removed member, sign out and sign out everywhere, one-step staff session, draft leakage, grouped emails),
`tests/portal/service-boundary.test.mjs` (in `npm test`: the one-file rule), `tests/portal/ui.mjs` (Chrome and WebKit
click-through and screenshots). The first three refuse to run against anything but the test project.

**Not in stage 1, or not connected.** Invoices (stage 2). The virus scanner: `virusScan()` in `src/lib/portal/files.ts`
is the hook and returns "not scanned"; the studio says so on every file. The email queue's scheduler: grouped follow-up
emails send when someone next uses the portal, or when `/api/portal/mail` is called; it needs a 10-minute schedule
(Vercel cron or an outside one) before real use. Export and delete a client on request (by hand in Supabase for now).
A copy of stored files. Ben's own login: not created.

## Release and undo

Nothing goes live without Ben's word. On release: apply the migration to the live project, switch off public sign-up there, add the portal's settings, replace the sample pages. The migration only adds tables and closes permissions the site does not use, so undoing a release means putting the previous version of the site back; the new tables can stay.

## Before the first real client

- Virus scanner chosen and connected; a copy of stored files arranged
- Independent security check
- Privacy page and terms reviewed
- A practice run of restoring a backup
