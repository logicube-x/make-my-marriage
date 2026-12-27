# Make My Marriage — project context for Google Antigravity

Continue the existing project at `/Users/arsh/Desktop/make-my-marriage`. Use this as background for the task I give you. The roadmap is a suggested order, not authorisation to implement every feature. If I provide only this brief, inspect current progress and recommend the next milestone before making changes.

## Product and priorities

Make My Marriage is a shared workspace for planning Indian weddings. The couple and authorised helpers coordinate one wedding per account. Guests use revocable private links without registering. One household has one primary contact and one reply per invited function. Corrected replies replace earlier answers. Keep the experience simple on phones and laptops. Use the existing visual design and accessible responsive components. I prefer working features and incremental testing. I cannot pay for a domain. Discuss costs or infrastructure changes before proceeding.

## Read first

Read AGENTS.md, README.md and the current summary and newest entries of docs/PROJECT_STATUS.md. Older milestone notes describe earlier states. Inspect git status and actual code, including untracked files, before assuming something is missing. Preserve all unrelated work. Read relevant sections of docs/PRD.md, docs/SYSTEM_DESIGN.md, docs/DB_DESIGN.md and docs/API_DESIGN.md. Use the separately supplied original OpenAPI specification for endpoint changes. If missing, request it before changing contracts. Surface conflicts and unapproved proposals. Preserve diagrams and exclude docs/ from automatic formatting.

## Current baseline as of 27 December 2026

- Email registration, verification, sign-in/out and MongoDB Atlas sessions work locally. Development shortcuts must stay out of production. Gmail sending and Google account sign-in are separate features.
- Wedding onboarding, saved templates, dashboard countdown, upcoming events, tasks, alerts and team access are in place. See /events, /tasks and /team. The homepage demo uses sample data.
- /guests and /invitations support household records, function selection, general or named wording, private links, eligibility, previews and RSVP filters. Guests reply per event at /invite. Single-family Resend delivery to a Gmail inbox and five saved replies were verified. Visually check organiser totals before proposing any RSVP dashboard rewrite.
- The optional Gmail API sender has passed mocked tests. Live Google consent and Gmail delivery remain open. See docs/ANTIGRAVITY_GMAIL.md. Only the matching verified account can send in Gmail mode. Resend is the default. Multiple families are preview-only.
- /expenses records actual INR payments. /day is Admin-only. Wedding website drafts and publishing, YouTube Live and private stream links already exist at /website, /live-streaming and /watch. Verify gaps before rebuilding any of these.

## Suggested next milestones

1. **Finish Gmail and RSVP validation.** Follow the separate Gmail prompt. Confirm the sender, one authorised email, inbox receipt, assigned functions and organiser totals. Keep acceptance and inbox delivery distinct.
2. **Test on a phone.** Plan a no-cost public HTTPS deployment using a host-provided address. Get approval before publishing. Set APP_ORIGIN to the exact public origin without a trailing slash. Check production secrets, verified accounts, session cookies and guest isolation. Generate a fresh invitation from the public origin. Test on a phone away from the laptop's network. Existing localhost links still point at the guest's own device.
3. **Complete family email campaigns (E1–E3).** Extend preview into confirmed batches of at most 50 individual messages. Recheck eligibility, persist progress and outcomes, resume interruption and prevent duplicates. Follow provider-specific retry rules. Review uncertain sends before any resend. Plan delivery tracking separately where the provider supports it. Do not assume Gmail supports Resend's idempotency features.
4. **Reminders and updates (I5).** Add immediate and scheduled reminders for unanswered functions on sent invitations. Skip removed families and failed or unsent invitations. Recheck replies at dispatch. Reuse the mail workflow for approved event updates.
5. **Vendor discovery (F2).** Search by service and area, show available contact details, ratings and directions, and handle empty results. Check Google Places credentials and costs before enabling it. No bookings or payments.
6. **Albums and thank-you sharing (G3–G4).** Private R2 storage and Atlas metadata, validated uploads, event albums, guest moderation, published photos, individual downloads, expiry dates and a separate gallery link for thank-you emails.
7. **Account and release work.** Google sign-in and secure account linking, password recovery, authenticated scheduled jobs, retention and cleanup, production email verification, accessibility and mobile regression checks. Address the existing React lint issues in a focused change. Complete the PRD release checks before launch.

## Engineering rules

Keep the single Next.js App Router app, React, strict TypeScript, Tailwind, Node 24, pnpm 12.30.1 and Mongoose. Read installed Next.js guidance before coding. Use thin src/app handlers, feature services and repositories under src/modules, server-only infrastructure in src/server and scheduled coordination in src/jobs. Keep team and guest access separate. Check current membership or grant and wedding scope on every protected operation. Store INR as integer paise and respect local wedding dates, time zones and unknown dates.

Keep secrets in server settings. Never expose .env.local, raw tokens, private links, addresses or credentials in chat, logs or Git. Test with synthetic data and two unrelated weddings. Obtain approval before sending real messages or deploying. Run relevant tests, formatting, lint, type checking and build. Record evidence, unresolved issues and skipped checks in docs/PROJECT_STATUS.md at each major milestone.

V1 excludes guest accounts, guest headcounts and categories, fixed budgets, vendor bookings, in-app payments, WhatsApp invitations, spreadsheet imports, custom card uploads, chat and bulk photo downloads.
