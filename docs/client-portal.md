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
2. Sign-in by code, Ben's second step, sessions, sign out everywhere.
3. Studio: today, client page, publish, people, new client.
4. Client area: overview, progress, files, messages.
5. Files and emails.
6. Every test above, in Chrome and Safari's engine, desktop and phone, light and dark. Then Ben tries it on a private preview.

## Release and undo

Nothing goes live without Ben's word. On release: apply the migration to the live project, switch off public sign-up there, add the portal's settings, replace the sample pages. The migration only adds tables and closes permissions the site does not use, so undoing a release means putting the previous version of the site back; the new tables can stay.

## Before the first real client

- Virus scanner chosen and connected; a copy of stored files arranged
- Independent security check
- Privacy page and terms reviewed
- A practice run of restoring a backup
