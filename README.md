# Make My Marriage

A shared wedding planner for Indian weddings. Visitors can explore the sample dashboard,
create an account at `/signup`, sign in at `/login` and sign out from `/account` or the homepage.
The public demo works without a database. Accounts and sessions use MongoDB.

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

The implemented endpoints under `/api/v1/auth` follow the [API design](docs/API_DESIGN.md).
Registration accepts `fullName`, `email` and `password`. Verification accepts `token` and the
browser's verification cookie. Login accepts `email` and `password`. Read the current account
with `GET /me`. For logout, fetch `GET /csrf?scope=TEAM` and send `data.token` in
`X-CSRF-Token` with a JSON body of `{}` to `POST /logout`.

Run `pnpm test:auth` against the development server on port 3000 with either local mode enabled.
It creates a random synthetic account and removes its user, sessions and test mail on exit.
Rate limit counters expire automatically.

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
