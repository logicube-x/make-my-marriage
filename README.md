# Make My Marriage

A shared wedding planner for Indian weddings. Visitors can explore the sample dashboard,
create an account at `/signup`, sign in at `/login` and sign out from `/account` or the homepage.
The public demo works without a database. Accounts, sessions and saved wedding setup use MongoDB.

## Run locally

Use Node.js 24.7 or later in the 24.x series for built-in Argon2id, and pnpm 12.30.1.
If you use nvm, run `nvm use` from the repository root
to select the version in `.nvmrc` once installed. Check your runtime with `node --version`.

From the repository root, use npm's runner to run the pinned pnpm version without a global install.

```sh
npm exec --yes --package=pnpm@12.30.1 -- pnpm install --frozen-lockfile
npm exec --yes --package=pnpm@12.30.1 -- pnpm dev
```

If pnpm 12.30.1 is already on your PATH, the shorter equivalents are
`pnpm install --frozen-lockfile` and `pnpm dev`.

Open [localhost:3000](http://localhost:3000) or use the address printed by Next.js.
Stop the development server with Ctrl+C.

## Check MongoDB locally

The public pages work without a database. To test the server connection, put these settings
in `.env.local` beside `package.json`. Git ignores this file.

```dotenv
MONGODB_URI="<your development connection string>"
MONGODB_DB_NAME=make_my_marriage_dev
```

Use a development database user and allow your current IP in Atlas. The database name setting
overrides any name in the URI. Run `pnpm db:check` to send a ping and disconnect. This check
does not create collections or test write permissions.

## Email accounts and sessions

1. Set the MongoDB variables above. Run `pnpm db:auth-indexes` once per database before opening
   registration. The migration adds unique email and token indexes and expiry indexes for
   sessions and rate limits. It does not drop existing indexes.
2. For local development, set `AUTH_DEV_AUTO_LOGIN=1` in `.env.local` and use a separate
   development database. Start `pnpm dev` and sign up. The account screen confirms you are
   logged in immediately. An existing account can sign in with its original password even if
   verification was pending. This mode leaves the email unverified. Its local sessions
   carry no wedding membership and are rejected outside this mode.
3. A seven-day session survives refreshes. **Sign out** revokes the current browser's
   session. A new login replaces its previous session.

To test the verification flow locally instead, unset `AUTH_DEV_AUTO_LOGIN`, set
`AUTH_LOCAL_MAIL=1` and leave Resend credentials unset. Restart the server and sign up.
Open the file shown in the form under `.auth-mail/` and enter the eight-digit code in the
same browser within 15 minutes. Resending replaces the pending code.

For deployment, set `APP_ORIGIN` to the exact public HTTPS origin without a trailing slash,
`RESEND_API_KEY` to a server-side secret and `RESEND_FROM` to a verified sender. Leave
`AUTH_DEV_AUTO_LOGIN` and `AUTH_LOCAL_MAIL` unset. Production requires verified email. Google sign-in and
password recovery are not connected yet.

### Single-family invitation emails

Run `pnpm db:mail-indexes` once per database for campaign, history and 90-day expiry indexes.
Use the sender settings above. In Invitations, preview one eligible family and choose
**Confirm & send** to request a real email. Multiple selections remain preview-only.
A localhost RSVP link works only on the machine running the app. Use the public HTTPS
origin for guests. Sent indicates provider acceptance. Check uncertain outcomes with the recorded provider
before attempting another send. Repeat confirmations of identical content reuse the result.

Run `pnpm test:mail` against a development database. It uses synthetic weddings and
intercepts provider requests without sending email.

#### Connect a single Gmail sender locally

Resend remains the default. For Gmail, enable Gmail API, allow the sender as a Google test
user and register a web client with redirect URI
`http://localhost:3000/api/v1/mail/google/callback`. Put `GMAIL_CLIENT_ID`,
`GMAIL_CLIENT_SECRET` and `GMAIL_REDIRECT_URI` in the ignored `.env.local`. Never commit
or share credentials. Rotate any exposed secret first.

1. Stop the dev server, then run `pnpm gmail:connect`. A temporary loopback listener uses
   port 3000 for five minutes. It handles the callback outside the application API.
2. Open [local Gmail setup](http://localhost:3000/connect-gmail) on the same computer.
   Choose the same verified address used to sign in to Make My Marriage. Google asks for
   email identity and permission to send. No inbox read permission is needed.
3. On success the command updates `.env.local` with `GMAIL_REFRESH_TOKEN`, `GMAIL_SENDER`
   and `INVITATION_PROVIDER=gmail`. Restart with `pnpm dev`. Check the provider in the preview
   before confirming. Gmail mode limits invitation sending to the matching team account.
   Account verification emails are unchanged.

In Google Testing mode, reconnect after seven days. To switch back, set
`INVITATION_PROVIDER=resend` and restart. Pending sends require their original provider.
For an unknown outcome, check Gmail Sent or Resend before taking action. There is no
automatic fallback. To disconnect, revoke the app in your Google account and remove the
saved refresh token. The local setup command is for development only.

The implemented endpoints under `/api/v1/auth` follow the [API design](docs/API_DESIGN.md).
Registration accepts `fullName`, `email` and `password`. Verification accepts `token` and the
browser's verification cookie. Login accepts `email` and `password`. Read the current account
with `GET /me`. For logout, fetch `GET /csrf?scope=TEAM` and send `data.token` in
`X-CSRF-Token` with a JSON body of `{}` to `POST /logout`.

Run `pnpm test:auth` against the development server on port 3000 with either local mode enabled.
It creates a random synthetic account and removes its user, sessions and test mail on exit.
Rate limit counters expire automatically.

## Save and resume wedding setup

Run `pnpm db:wedding-indexes` once per database before allowing wedding creation. It creates
membership and event indexes, a task deadline index and a unique index on weddingId and
templateKey for generated tasks. Rerun it when upgrading from the template preview.
Restart the development
server after changing Mongoose schemas so cached models pick up the new fields.

From `/account`, choose **Start planning**. Choose a tradition in Step 3 and select
**Review suggestions** to customise the function list and preview the tradition’s checklist.
**Create my wedding plan** saves the selected functions and optional checklist in MongoDB.
Expand **Saved plan** to see functions and tasks. The checklist is for the chosen tradition as
a whole. Applying a template adds missing functions and tasks. Skipping it clears the tradition
and retains earlier work. New automatic tasks default to seven days before the wedding.
Without a date they stay undated. Changing the date moves only pending automatic deadlines.
**Open dashboard** returns to the saved plan at `/onboarding`. Edits to details,
date and tradition save there too. A stale edit is rejected. Reload to see the latest version.
Entries before the first completed setup and unsaved edits stay on the page only.

The dashboard counts calendar days in the wedding’s saved time zone and updates at local
midnight. It shows “Date to be confirmed” until a date is set, “Wedding today” on the
day and “Celebration complete” afterwards. Run `pnpm test:countdown` to check calendar
behaviour without a database.

Skipping the details step while editing keeps the last saved details. You can update names
on or after the wedding day if you keep the date and time zone unchanged.

For verified accounts, one transaction creates the draft wedding and first membership and
rotates the current session without extending its expiry. Other sessions for the account
require a fresh sign-in. Local auto-login accounts store a private draft on the user record.
It grants no membership and does not transfer to verified accounts. Drafts keep function names and checklist
keys. Verified accounts store events and tasks in wedding-scoped collections. Individual event
and task editing is pending.

With the local server running on port 3000 and the development database configured, run
`pnpm test:onboarding` to exercise isolated weddings, concurrent saves, session rotation
and retention deadlines. For browser coverage, install Chromium once with
`pnpm exec playwright install chromium` and run `pnpm test:onboarding:browser`.
Both tests remove their temporary records on exit.

## Manage wedding events

Verified weddings manage individual functions at `/events` and open each function's
mini-dashboard at `/events/[id]`. The Overview dashboard shows upcoming scheduled functions
from MongoDB (`P2`). Dated functions appear chronologically first; undated functions stay in
a separate **Date to be confirmed** section.

The REST contract lives under `/api/v1/events` (`GET`, `POST`) and `/api/v1/events/[id]`
(`GET`, `PATCH`, `DELETE`). Writes require `Origin` and `X-CSRF-Token` checks (from
`GET /api/v1/auth/csrf?scope=TEAM`). `PATCH` and `DELETE` require the current `rev` and return
`409 REV_CONFLICT` with `currentRev` on stale edits. Ordinary edits reject `status` and block
schedule changes on an event happening today or `IN_PROGRESS` (`403 LIVE_CHANGE_FORBIDDEN`).
Family coordinates are validated in latitude/longitude and stored as GeoJSON
`[longitude, latitude]`.

Run `pnpm test:events` for date/time and schema unit tests without a database, and
`pnpm test:events:integration` against the running local server and development database to
verify CRUD, cross-wedding isolation, revision conflicts and live-day guards.

## Manage wedding tasks and alerts

Verified weddings manage checklist tasks at `/tasks`, backed by `/api/v1/tasks` (`GET`,
`POST`) and `/api/v1/tasks/[id]` (`PATCH`, `DELETE`). Tasks support optional links to active
events and team members, status/event/assignee filters, completion/reopening and `AUTO`,
`MANUAL` or `NONE` due-date modes. Moving the wedding date shifts only pending `AUTO` tasks.

Event lists display real pending task counts, `/events/[id]` shows linked tasks with inline
checkboxes and the Overview dashboard (`/onboarding`) shows overdue pending tasks in
**Important alerts (`P3`)**. Run `pnpm test:tasks` for unit tests and
`pnpm test:tasks:integration` against the running local server and development database.

## Manage wedding team members

Run `pnpm db:access-indexes` once per database before issuing team invitations. It adds
unique `tokenDigest`, `[weddingId, householdId]` and TTL `expiresAt` indexes on
`accessGrants`.

Verified weddings manage members and pending invites at `/team` and accept single-use links
at `/team/accept#token=...`. Founding Admins can invite the couple before an Organiser joins;
after an Organiser joins, only Organisers can invite or remove members. Removals unassign
the member's tasks, protect the last Organiser (`409 LAST_ORGANISER`) and revoke active
sessions immediately inside a transaction serialised on `weddings.teamRev`.

Run `pnpm test:team` for schema unit tests and `pnpm test:team:integration` against the
running local server and development database.

## Manage guest households and RSVPs

Run `pnpm db:household-indexes` once per database before creating family records. It adds
`[weddingId, nameKey, _id]` and `[weddingId, replies.eventId]` indexes on `households`.

Verified weddings manage one primary contact per household at `/guests` (backed by
`/api/v1/households`, `/api/v1/households/[id]` and `/api/v1/households/[id]/replace-link`).
Each household gets a unique `/invite#token=...` link (`kind: 'FAMILY'` in `accessGrants`).
Guests exchange the fragment token via `POST /api/v1/guest/exchange` for an isolated
`__Host-mmm-guest` session cookie, view only invited functions via
`GET /api/v1/guest/invitation` and reply independently via `PUT /api/v1/guest/rsvp/[eventId]`
using `GET /api/v1/auth/csrf?scope=GUEST`. `/events` and `/events/[id]` display live
household RSVP totals.

Run `pnpm test:households` for unit tests and `pnpm test:households:integration` against the
running local server and development database.

## Track wedding expenses

Run `pnpm db:expense-indexes` once per database before recording payments. It adds unique
`[weddingId, requestId]` idempotency and `[weddingId, paidAt: -1, _id: -1]` pagination
indexes on `expenses`.

Verified weddings track actual completed INR payments at `/expenses` (backed by
`/api/v1/expenses` and `/api/v1/expenses/[id]`). Amounts are stored as positive safe integer
paise (`amountPaise`) without budgets or settlements. `POST` uses `requestId` for safe
idempotent retries (`201` new, `200` identical replay, `409 REQUEST_CONFLICT` on mismatch).
`PATCH` and `DELETE` enforce optimistic `rev` checks (`409 REV_CONFLICT`); `DELETE` requires
`{ rev, confirm: true }` and returns `204`. Filtering by `method` and cursor pagination
(`limit`, `cursor`) keep the full wedding `totalPaise` and `paymentCount`.

Run `pnpm test:expenses` for unit tests and `pnpm test:expenses:integration` against the
running local server and development database.

## Admin Wedding Day Mode

Admins coordinate live event status (`SCHEDULED`, `IN_PROGRESS`, `COMPLETED`) and day-of
delays at `/day`, backed by `GET /api/v1/day` and `PATCH /api/v1/day/events/[id]`.
Organisers receive `403 ADMIN_ONLY` on direct API calls and see a restricted notice at
`/day`. Time changes recompute `startsAt` in the wedding's time zone, preserve existing
RSVPs and other functions, appear immediately on `/invite` and show affected households
with a pre-filtered link to `/guests?eventId=...`. While visible, `/day` refreshes every
15 seconds and preserves the last schedule with a Retry control on connection failure.

Run `pnpm test:day` for unit tests and `pnpm test:day:integration` against the running
local server and development database.

## Wedding website and YouTube Live

Rerun `pnpm db:wedding-indexes` once per database to add the unique partial index on
`weddings.site.slug`.

Verified weddings edit and preview drafts at `/website` (`GET`/`PUT /api/v1/site`) and
publish snapshots (`POST /api/v1/site/publish`). Guests with a `FAMILY` session read only
published copy via `GET /api/v1/guest/site` inside `/invite`. Teams manage Unlisted
YouTube Live settings and revocable `STREAM`-only links at `/live-streaming`
(`GET`/`PUT /api/v1/stream`, `GET`/`POST /api/v1/links`, `DELETE /api/v1/links/[id]`).
Stream-only links open at `/watch#token=...` and are strictly blocked (`403`) from reading
invitations, website copy or RSVPs.

Run `pnpm test:site` for unit tests and `pnpm test:site:integration` against the running
local server and development database.

## Commands

Use the npm runner prefix above for any command if pnpm is unavailable on your PATH.

| Command             | Purpose                                                                       |
| ------------------- | ----------------------------------------------------------------------------- |
| `pnpm dev`          | Start the development server with live updates                                |
| `pnpm lint`         | Run the Next.js and TypeScript ESLint rules with zero warnings allowed        |
| `pnpm typecheck`    | Generate Next.js route types and check TypeScript without emitting JavaScript |
| `pnpm format:check` | Check formatting without changing files                                       |
| `pnpm format`       | Format source, root guides and configuration with Prettier                    |
| `pnpm build`        | Create the production build                                                   |
| `pnpm start`        | Serve a completed production build locally                                    |

Run the format check, linter, type check and build before submitting changes.
Keep `pnpm-lock.yaml` with dependency changes. Prettier skips `docs/` and generated files.

## Project layout

- `src/app/layout.tsx` sets document metadata and imports the global CSS using the `@/` alias.
- `src/app/page.tsx` renders the homepage at `/` using `src/modules/home/components`.
- `public/home` contains the wedding photos. Fonts and their licenses are in `src/styles/fonts`.
- `src/styles/globals.css` loads Tailwind CSS and scopes its source scan to `src/`.
- [AGENTS.md](AGENTS.md) describes the modular monolith, coding conventions and checks.
- [Product requirements](docs/PRD.md), [system design](docs/SYSTEM_DESIGN.md),
  [database design](docs/DB_DESIGN.md) and [API design](docs/API_DESIGN.md) describe
  the planned application. Feature modules and integrations will be added incrementally.

## Vendor discovery

Open `/vendors` as a verified wedding member. With no configuration, a search
offers a Google Maps link for the requested service and locality.

In-app listings require Places API (New). Review billing and quotas before setting
`GOOGLE_PLACES_API_KEY` in the server environment. Restrict the key to that API.
Text Search requests up to ten results including ratings, phone numbers and websites.
Each member can make 30 requests per wedding per fixed 15-minute window. Reloading a
results URL can run another search. The application does not store listings.

Run the browser test against a local development database and server with the key
unset. Run unit tests with simulated responses using
`node --conditions=react-server --test src/modules/vendors/vendor.test.mjs`.
