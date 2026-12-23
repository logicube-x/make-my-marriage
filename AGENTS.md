# Make My Marriage development guide

Make My Marriage is a shared planning workspace for Indian weddings. The couple and authorised
family manage the plan. Guests follow scoped private links. Work within the approved phase.
Add folders, configuration and dependencies only when a feature needs them.

## Project references

Read the relevant sections before changing behaviour.

- [PRD](docs/PRD.md) defines product rules, release scope and acceptance scenarios.
- [System design](docs/SYSTEM_DESIGN.md) defines the modular monolith, providers and operations.
- [Database design](docs/DB_DESIGN.md) defines records, relationships, indexes and retention.
- [API design](docs/API_DESIGN.md) defines the proposed REST contract and flags pending decisions.

Use the separately supplied original OpenAPI specification when implementing endpoints. Do not
regenerate it. Reconcile conflicts with the user before changing the affected behaviour. Keep
unapproved proposals distinct from requirements. Incorporate the four API database refinements
during the relevant feature phases. Preserve the design documents and embedded diagrams during
unrelated work. Exclude `docs/` from automatic formatting.

## Project status

Read [Project status](docs/PROJECT_STATUS.md) before starting a major feature. Update it as part
of the same change whenever a major feature starts, reaches a milestone or is completed.

- Keep the current summary accurate and add new milestones at the top of the log. Update the
  existing entry as work progresses and preserve earlier milestones.
- Record the date, status, what works, how it was verified and any remaining limitations.
  Link the commit or pull request when available.
- Mark a feature complete only when its agreed scope has been verified. Distinguish previews
  and sample data from working features. Skip routine fixes unless they change a feature's status.

## Architecture and ownership

- Keep a single Next.js App Router application with React, strict TypeScript and Node.js.
  Discuss changes to deployment boundaries or infrastructure before adopting them.
- Keep routes, layouts and thin HTTP handlers in `src/app`. Use route groups for different
  layouts. The team manages streaming at `(workspace)/live-streaming/`.
- Organise features under `src/modules/<feature>`. Start flat. For Events, introduce
  `event.model.ts`, `event.repository.ts`, `event.service.ts`, `event.schema.ts`,
  `event.types.ts` and `event.service.test.ts` as needed. Keep feature UI in `components/`
  and feature hooks in `hooks/` within that module.
- Services own policy, business rules and workflow coordination. Repositories own scoped
  Mongoose operations. Models define persistence constraints. Use another module's service
  for cross-feature workflows. Avoid circular dependencies and generic CRUD abstractions.
- Share reusable UI in `src/components`, hooks in `src/hooks`, design tokens and global CSS
  in `src/styles`, browser-safe utilities in `src/lib` and cross-feature types in `src/types`.
  Put shared infrastructure in `src/server` and background coordination in `src/jobs`.

## UI and HTTP

- Prefer Server Components. Call authorised services directly for server-rendered reads.
  Use Client Components for interactions and keep server imports out of browser bundles.
  Mark models, repositories, server services and provider code as server-only when introduced.
- Use responsive, accessible Tailwind UI. Handle loading, empty, error and success states.
  Preserve user input on recoverable failures. Keep domain decisions out of components.
- Keep REST routes under `/api/v1`. Validate inputs, reject unknown fields as specified,
  resolve trusted request context and map service results to explicit response types.
  Never return raw database documents or provider errors.
- Follow the API contract for status codes, cursors, revision conflicts, retry keys,
  `data` or `error` envelopes and request IDs. Keep personal responses private and uncached.

## Identity, security and data

- `src/modules/auth` owns users, registration, verification, login, Google identity linking
  and recovery. Use application-owned authentication with maintained security libraries.
- `src/server/auth` owns database sessions, token digest lookup, cookies, rotation,
  revocation and team or guest request contexts. Recheck current membership or active
  grant on each protected request. Keep team and guest scopes separate.
- `src/server/security` owns general utilities for Argon2id, secure tokens, origin checks,
  CSRF and shared rate limits. Keep secrets in server-side environment settings.
- Membership policy belongs to Members and guest grant policy to Access. Preserve one active
  wedding per account, protect the last Organiser after the couple joins and enforce
  Admin-only Wedding Day Mode, including direct requests.
- Resolve wedding scope from verified access. Match the wedding on every wedding-owned read,
  write, join and referenced record. Resource IDs and client-supplied roles grant no authority.
- Reuse a bounded Atlas connection per warm instance. Review indexes through migrations.
  Use atomic updates, revisions, idempotency and transactions where the workflow requires them.
- Store INR amounts as integer paise. Keep calendar dates separate from UTC instants.
  Use the wedding time zone and support unknown dates. Count household replies per event.

## Delivery, media and operations

- `src/modules/mail` owns campaigns, recipient outcomes, leases, deduplication and retry rules.
  Process up to 50 individual messages per batch. Recheck eligibility before dispatch.
  Reconcile uncertain outcomes before resending. Send verification and recovery mail promptly.
- `src/jobs/mail` coordinates bounded scheduled work using the same services as dashboard
  actions. Persist progress in MongoDB. Authenticate Vercel Cron separately from browser users.
- `src/server/integrations/resend` handles provider requests and result translation.
  Keep Google and Cloudflare R2 adapters under `src/server/integrations` as needed.
- Store images privately in R2 and keep metadata in Atlas. Validate staged uploads before
  publication. Require review for guest uploads. Enforce expiry before physical cleanup and
  retain keys until deletion succeeds.
- Log request ID, route template, status, duration and safe counts. Exclude names, addresses,
  raw URLs, tokens, cookies, credentials, signed links and request bodies.

## Code and change conventions

- Use kebab-case paths, PascalCase components and types, camelCase functions and hooks
  prefixed with `use`. Use singular model names, a `Schema` suffix for validation schemas
  and UPPER_SNAKE_CASE for environment variables and error codes.
- Use `@/` for imports from `src/`, type-only imports where applicable and named exports
  except for framework conventions. Avoid explicit `any`. Validate untrusted values.
- Follow Prettier with two spaces, single quotes, semicolons, LF and a 100-column target.
- Use the pinned pnpm version and keep `pnpm-lock.yaml` in sync. Avoid global installs,
  duplicate lockfiles and speculative packages. See [README](README.md) for local commands.
- Prefer short-lived branches and focused Conventional Commits when Git work is requested.
  Preserve unrelated edits. Keep secrets, generated output and dependency directories out of Git.

## Verification

Run `pnpm format:check`, `pnpm lint`, `pnpm typecheck` and `pnpm build` for the foundation.
Use `pnpm dev` to verify affected pages. Run applicable tests as features are introduced.
Colocate unit tests with features and put integration and browser tests under `tests/`.
Use synthetic households and two unrelated weddings for access and isolation tests.
Check failure paths, concurrent changes and retries. Keep contracts and relevant documentation
consistent. Report any skipped checks, failures or unresolved decisions.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
