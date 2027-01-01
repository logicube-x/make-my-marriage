# Make My Marriage project status

## Current status

**Feature-complete core · Launch polish shipped · Vendor Discovery (F2) live via Mappls + Geoapify · 2027-01-01**

The custom domain (`https://makemymarriag.me`), Google sign-in, verified Resend sending
(`noreply@makemymarriag.me`), live private **Backblaze B2** storage (`sharp` 480px WebP
thumbnails, daily Vercel Cron cleanup), **Photo Gallery (`G3–G4`)**, **V2 Digital Invitation
Designer** (`/invitations/designer`), **direct team invite emails**, **website hero photo
picker**, **one-tap WhatsApp sharing**, **client-side printable QR code cards**, **safe
CSV exports**, and **Vendor Discovery (`F2`)** (combining **Mappls** for Indian local POI
depth + **Geoapify** for global OpenStreetMap coverage) are built and verified. Google Places
API integration remains ready as an automatic override once `GOOGLE_PLACES_API_KEY` is added
after Google Cloud billing review.

| Area | Verified so far | Still to verify |
| --- | --- | --- |
| Photo Gallery (G3 Phase 1) | `/gallery`, `/gallery/[eventId]`, `/gallery/moderation`, upload drawer, full-screen lightbox viewer (keys + swipe), share/expiry drawer, and signed-out guest `/gallery#token=...` view all pass unit (`8/8`), Atlas integration (`10/10` acceptance criteria), and Chromium E2E tests (`1440px` & `390px`). | Confirm production storage and cleanup configuration. REST routes await the original OpenAPI specification. |
| Invitations (5.5.1–5.5.2) | At `/invitations`, filter household replies by function, check eligibility and preview general or personalised cards. | Multiple families can be previewed together. |
| Resend (5.5.3, E1–E3) | Bulk campaigns chunk into batches of 50 with retries and campaign progress. Live 2-family Resend test delivered the primary Gmail invitation and marked the `+` alias `Failed` with retry ready. | Run a live reminder or schedule update test when ready. |
| Reminders & updates (I5) | `REMINDER` emails include only unanswered functions from sent invitations and recheck live replies before dispatch. `UPDATE` emails require affected functions, preserve RSVPs, and enforce `ADMIN`-only live-day sends. | Test in browser against controlled test families. |
| Gmail API (5.5.3) | Local OAuth callback and sending logic passed tests with simulated Google responses. | Complete live consent, confirm token refresh and send one approved test email. |
| Guest access | A public invitation opened on mobile and the RSVP was recorded with 3 attending and 2 declining. | Verify corrections across multiple functions. |

### Next steps for the current milestone

**Digital Invitation Designer**
1. Verify a live approved gallery photo in the editor, both export formats and the private guest view.
2. Check the fallback after photo expiry and verify signed-in editing on the custom domain.

**Gallery follow-up (`G3–G4`)**
1. Provide the **original OpenAPI specification** file before implementing gallery REST routes
   (`/api/v1/albums`, `/api/v1/photos/*`, `GALLERY` `/api/v1/links`, and `THANKS` mail).
2. **Live Backblaze B2** verified locally (`eu-central-003`, private bucket
   `make-my-marriage-photos-arsh`: server PUT/GET, presigned GET `200`, unsigned GET `401`,
   presigned PUT `200`, delete cleanup). Before deploying live, add the same 5 `STORAGE_*`
   env vars in Vercel, set Lifecycle to keep only the last version, and add CORS rules for
   `https://makemymarriag.me` and `http://localhost:3000` when direct browser uploads are
   enabled via REST.
3. Confirm Vercel `CRON_SECRET` and verify scheduled cleanup in production.

**Vendor Discovery (`F2`) · Live via Mappls + Geoapify (Google Places paused)**
- Live Indian + global vendor search uses `src/server/integrations/mappls/places.ts` +
  `src/server/integrations/geoapify/places.ts` (`MAPPLS_API_KEY` + `GEOAPIFY_API_KEY`).
- Google Places adapter (`src/server/integrations/google/places.ts`) is preserved and activates
  automatically once Google Cloud billing verification clears, **Places API (New)** is enabled,
  and `GOOGLE_PLACES_API_KEY` is added. OpenAPI REST endpoint awaits the original OpenAPI file.

**Other pending setup**
- Keep Gmail sender authorisation separate from Google sign-in; rotate any exposed secret
  before connecting live Gmail sending.

### Existing functionality

Other features verified locally include wedding onboarding through Step 4.4, dashboard
countdown (`P1`), template persistence (Step 5.2), Event Management (`P4` / Step 5.3),
Upcoming Events (`P2`), Task Management (`P5` / Step 5.4), Important Alerts (`P3`), Team
Members (`W3`), guest management, private links and per-function RSVPs, Expenses (`F1`), Admin Wedding Day Mode
(`F3`) and Wedding Website & YouTube Live (`G1–G2`). Verified accounts manage functions at
`/events`, tasks at `/tasks`, families at `/guests`, team invitations at `/team`, actual INR
payments at `/expenses`, website drafts/publishing at `/website`, YouTube Live & stream-only
links at `/live-streaming` and (Admins only) live day-of controls at `/day`. Guests follow
private `/invite#token=...` or `/watch#token=...` links without creating accounts.

Testing and code review are complete for email signup, login, logout and MongoDB Atlas
sessions. Open tabs update when the user signs in or out. Local dev supports
`AUTH_DEV_AUTO_VERIFY=1` for instant verified signups without `.auth-mail/` codes,
`AUTH_DEV_AUTO_LOGIN=1` for private drafts or `AUTH_LOCAL_MAIL=1` for file-based code
verification. Production always requires email verification.

The homepage demo uses sample data.

### Selected V2 roadmap

The owner selected four features. The sequence and first versions below are proposals.
The original V1 requirements still apply to the current release.

1. **Digital wedding invitation designer.** Start with a few editable templates.
   Preview a household's invitation on mobile and reuse its existing private RSVP flow.
2. **WhatsApp invitation sharing.** Let the organiser preview a personalised message
   and share one household's private invitation at a time. Keep email available.
3. **QR code wedding check-in.** Let authorised staff scan a separate check-in code,
   confirm the number arriving and handle repeat scans and manual entry per event.
   Keep actual attendance separate from RSVP counts.
4. **Vendor management.** Start with manual vendor records, contacts, quotes and event
   assignments. Google Places discovery remains paused and can be connected later.

### Release checks

Verify password recovery, scheduled cleanup, mobile accessibility and production mail.
Resolve outstanding lint errors and run the PRD release checks.

## Milestone log

### Digital Invitation Designer — editor, exports and guest invitation

**Deployed · 2026-12-31**

Vercel reported success for [0c42926](https://github.com/logicube-x/make-my-marriage/commit/0c4292617c94e2955eafdec2943aff3a773f42f2).
Chromium confirmed that signed-out visitors to the designer on `makemymarriag.me` reach login.

The owner confirmed local editing and publishing. The test gallery had no approved photos.

Integrated the [Stitch designs](https://stitch.google.com/projects/13048191472359341080).
Open Invitations → Design invitation to edit Royal Rajwada, Garden Bloom or Modern Minimal.
Each wedding has one team draft and one published snapshot. Publishing changes existing private
guest invitations without sending mail. Previews use household greetings and invited functions.
PNG downloads the selected page. PDF downloads all pages. Optional photos use approved private
gallery thumbnails.

Three unit tests passed. Local Chromium checks at 1440px and 390px covered draft persistence,
named and general previews, PNG width, multi-page PDF, stale writes, publishing, private draft
isolation and an actual test RSVP. A second synthetic wedding could not preview the first
wedding's household. Review addressed blank lines, render memory and edits during saves.
Formatting, focused lint, typecheck and production build passed. Repository lint still reports
14 existing React hook errors. Live gallery photos, the full regression suite and signed-in
production verification remain pending.

### Vendor Discovery live via Mappls + Geoapify (F2)

**Verified locally with live Mappls Static Key + Geoapify API (no credit card required) · 2027-01-01**

Upgraded `/vendors` (`findVendors()`) to combine **Mappls (MapmyIndia)** for hyper-local Indian
neighborhood shops/vendors and **Geoapify Places API** for worldwide OpenStreetMap coverage,
deduplicating up to 30 unique listings per search while keeping Google Places
(`src/server/integrations/google/places.ts`) ready as an automatic primary provider if
`GOOGLE_PLACES_API_KEY` is added later:

- **Shared global geocoding (`src/server/integrations/geoapify/places.ts`):** Uses both
  `geocode/autocomplete` and `geocode/search` (`limit=5` each) to resolve ambiguous names like
  `Delhi, India` vs `Delhi, LA, USA` and suburbs like `Tandalja, Vadodara` accurately across
  India and worldwide. Removes `catering.cafe` noise, applies word-boundary filters, excludes
  roads/paint shops/museums/passport booths, and shares one geocode lookup across providers.
- **Mappls India adapter (`src/server/integrations/mappls/places.ts`):** Uses `search.mappls.com`
  with a single Static Key (`MAPPLS_API_KEY`), verified category codes (`RTSCLT`, `RTSEVT`,
  `COMBAN`, `RTSSTU`, `RTSFLR`, `RTSSLN`, `RTSJWL`, `FODSWT`, `FODBAK`, `RTSPRN`), `HTTP 204`
  handling, `25 km` distance filtering, locality-first scoring, strict catering/decor/florist
  filtering, and automatic skip for non-India searches.
- **Combined UX (`vendor.service.ts`, `vendor-results.tsx`, `vendor-search.tsx`, `page.tsx`):**
  Merges & deduplicates across providers (keeping richest phone/website/address), displays
  accurate combined attribution (`Powered by Mappls & Geoapify`) with a one-click
  `More on Google Maps ↗` link, enabled the `Photo Gallery` sidebar link (`/gallery`), and
  updated search copy/placeholders for worldwide use.
- **Verified:** `prettier`, `eslint --max-warnings=0`, `tsc --noEmit`, `vendor.test.mjs`
  (`8/8`), and live smoke tests across Indian suburbs/cities (`Clothes @ Tandalja, Vadodara`
  `8 -> 30`, `Caterers @ Tandalja, Vadodara` `0 -> 8`, `Decorators @ Tandalja, Vadodara`
  `0 -> 17`, `Caterers @ Surat` `1 -> 8`, `Photographers @ Vadodara` `1 -> 26`,
  `Venues @ Delhi, India` `30`, `Makeup @ Surat` `30`, `Sweets @ Jaipur` `30`,
  `Jewellery @ Vadodara` `21`) plus global cities (`London`, `Paris`, `New York`, `Toronto`,
  `Dubai`, `Tokyo`, `Sydney`). User manually verified locally and confirmed much better results.
- **Required on Vercel:** Add `GEOAPIFY_API_KEY` and `MAPPLS_API_KEY` under Production
  Environment Variables before deploying.

### Launch polish bundle: hero photo, WhatsApp share, QR cards & CSV exports

**Verified locally · 2027-01-01**

Added 4 high-impact finishing features with zero external API keys or new backend endpoints:

- **Wedding website hero photo picker:** Reused existing `siteSnapshotSchema.heroKey` across
  `site.types.ts`, `site.schema.ts` (strict wedding photo key regex), `site.service.ts`
  (approved-only, same-wedding validation + short-lived signed `heroUrl`),
  `src/app/website/page.tsx`, `website-editor-view.tsx` (replaces the old placeholder), and
  `guest-invite-view.tsx`.
- **One-tap WhatsApp share & printable QR code cards:** Created `src/lib/share.ts` and
  `src/components/share-link-actions.tsx` using client-side `qrcode` (`#183f34` on `#faf9f5`,
  printable PNG card export — private `#token=...` links never leave the browser). Wired into
  `gallery-share-drawer.tsx`, `thank-you-view.tsx`, `live-streaming-view.tsx`, and
  `guests-view.tsx`.
- **Safe CSV exports:** Created `src/lib/csv.ts` (RFC 4180 quoting, UTF-8 BOM for ₹/Indian
  names, formula-injection neutralization for `=`, `+`, `-`, `@`, tab, CR). Added `Export CSV`
  to `/guests` (with per-event RSVP columns) and `/expenses` (INR amounts + total row).
- **Verified:** `prettier --check .`, `eslint . --max-warnings=0` (0 errors, 0 warnings),
  `tsc --noEmit`, `23/23` unit tests (including `tests/share-and-csv.test.mjs`), and
  `next build` (58/58 routes).

### Scheduled photo cleanup cron (G3 storage retention)

**Built & verified locally · awaiting Vercel `CRON_SECRET` · 2026-12-30**

Implemented daily bounded cleanup for expired Backblaze B2 objects via Vercel Cron:

- **Job:** `src/jobs/photo-cleanup.ts` reuses `cleanupExpiredPhotos()` (`photo.service.ts`) in
  bounded batches of 50 (up to 4 batches / 20s per run), deleting `24h` abandoned uploads,
  `7d` rejected guest photos, manually removed photos, and `6m` expired wedding galleries
  while retaining Atlas keys if object deletion fails.
- **Auth & route:** `src/server/security/cron-auth.ts` (SHA-256 + `timingSafeEqual`, fails
  closed if `CRON_SECRET` is unset or under 16 chars) and
  `src/app/api/internal/cron/photos/route.ts` (`Cache-Control: private, no-store`, safe count
  logging only).
- **Schedule:** `vercel.json` runs daily at `03:00 UTC` (`08:30 IST`, free on Vercel Hobby).
- **Verified:** `prettier`, `eslint --max-warnings=0`, `tsc --noEmit`, `tests/photo-cleanup.test.mjs`
  (`3/3`), and `next build`.
- **Required on Vercel:** Add `CRON_SECRET` (random 32+ char string) under Production
  Environment Variables before deploying.

### Wedding Photo Gallery Phase 2 — Thank-You & Gallery Distribution (G4)

**Verified locally & with live Resend delivery · 2026-12-29**

Implemented **Phase 2 (`G4`)** reusing `Wedding.site.published.thankYou`, `MailBatch`
(`purpose: 'THANKS'`), `mail.repository.ts`, `createGalleryLink()`, and Resend/Gmail adapters
(styled from Stitch Screen `14` — desktop `1440px` + responsive mobile `390px`):

- **Backend:** `src/modules/gallery/thanks.types.ts`, `thanks.schema.ts` (strict pure-TS
  validation rejecting unknown fields), `thanks-email.ts` (escaped HTML + text with album
  summary, private link, and gallery expiry date), `thanks.service.ts` (`getThanksOverview`,
  `publishThankYouMessage`, `previewThanksCampaign`, `sendThanksCampaign`,
  `sendNextThanksBatch`, `retryFailedThanks`, `listThanksRecipients`), and `thanks.actions.ts`.
- **UI & routing:** `/gallery/thanks` (`src/app/gallery/thanks/page.tsx` +
  `src/modules/gallery/components/thank-you-view.tsx`) linked from `/gallery`
  (`Thank-you & send`), with thank-you editor + live guest card preview, recipient selection
  and preview dialog (flags missing/invalid emails separately), explicit send confirmation,
  50-recipient batch progress, failed-only retry, and recipient delivery status table.
- **Exhaustive mail purpose update:** Added `'THANKS'` to `mailPurposes` across
  `src/modules/mail/*` and `invitations-view.tsx` while guarding legacy
  `/api/v1/invitations/*` endpoints away from `THANKS` until the OpenAPI spec arrives.
- **Verified:** `prettier --check .`, `eslint . --max-warnings=0`, `tsc --noEmit`,
  `next build` (57/57 routes including `/gallery/thanks`), G4 unit tests (`3/3`:
  `thanks.schema.test.mjs`), and Atlas integration test (`tests/thanks.integration.mjs` —
  publish note, preview deduplication, 52 households chunked into `50 + 2`, double-submit
  guard, `Sent`/`Failed` tracking, failed-only retry, cross-wedding isolation, expired
  gallery `410` denial, full cleanup), and manual live Resend delivery confirmed from
  `noreply@makemymarriag.me` to an external inbox via `/gallery/thanks`.
- **Also fixed:** `accessGrants` collection casing in `tests/gallery.browser.mjs` cleanup.

### Wedding Photo Gallery live Backblaze B2 + Chromium verification (G3 Phase 1)

**Verified locally with live private Backblaze B2 · 2026-12-28**

Connected live **Backblaze B2** (`eu-central-003`, private bucket
`make-my-marriage-photos-arsh`) using `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`,
and `sharp` 480px WebP thumbnails, then ran end-to-end Chromium verification against Atlas and
B2:

- **Fixed live upload staging lookup** in `src/modules/gallery/gallery.actions.ts`
  (`uploadTeamPhotoAction` and `uploadGuestPhotoAction` now read `stagingKey` from MongoDB
  instead of parsing mock `/upload/` URLs).
- **Fixed guest gallery race condition** in `src/modules/gallery/components/guest-gallery-view.tsx`
  (added `tokenRef`, `requestIdRef`, and effect cancellation guard so React StrictMode
  double-loads and fast album switches never pass an empty token or overwrite newer views).
- **Verified:** live B2 smoke test (`PUT`/`GET`, presigned `GET` `200`, unsigned `GET` `401`,
  presigned `PUT` `200`, delete cleanup) and full `tests/gallery.browser.mjs` E2E (`18.5s`):
  real `800×600` JPEG with injected GPS EXIF uploaded to B2 (`3119B` GPS stripped, `392B`
  `480×360` WebP thumbnail), rendered via signed URL in Chromium, mobile `390px` layout,
  share link, isolated guest view/upload, moderation approve, revocation, and full Atlas +
  B2 cleanup.

### Wedding Photo Gallery UI & browser verification (G3 Phase 1C)

**Verified locally with dev mock storage · 2026-12-28**

Implemented the Photo Gallery routes and interactive UI informed by the 14 generated screens
(`01`–`14`) in the [Stitch project](https://stitch.google.com/projects/13048191472359341080),
wired to `photo.service.ts` via Server Components and Server Actions (`gallery.actions.ts` /
`gallery.previews.ts`) while keeping `/api/v1/*` REST routes pending the original OpenAPI file:

- **App Router pages:** `/gallery` (`GalleryDashboardView` for signed-in team; public
  `GuestGalleryView` for `/gallery#token=...` with zero team data queried), `/gallery/[eventId]`
  (`AlbumDetailView`), `/gallery/moderation` (`PhotoModerationView`), and `/gallery/loading.tsx`.
- **Interactive components:** `GalleryShell`, `PhotoUploadDrawer` (drag-and-drop + mobile
  upload, previews, progress, retry preserving `uploadId`, GPS-strip notice, guest pending
  confirmation), `PhotoViewerModal` (`<dialog>` lightbox with arrow keys, Prev/Next, touch
  swipe, download, team remove), and `GalleryShareDrawer` (retention policy, expiry warning,
  create/copy/revoke gallery-only links with optional guest uploads).
- **Navigation:** Enabled `Photo Gallery` links (`/gallery`) across all workspace views and
  `workspace-preview.tsx` (leaving Vendor Discovery files untouched).
- **Fixes from verification:** Prevented `PhotoUploadDrawer` from revoking earlier batch blob
  URLs or clearing success state when `albums` updates after upload; switched `AlbumDetailView`
  removal confirmation to native `<dialog open:flex>` and closed the lightbox before opening
  it; preserved guest album pagination cursor and added album-switching loading skeletons;
  fixed `exactOptionalPropertyTypes` and narrowed sidebar link branches.

Verified: `prettier --check .`, `eslint . --max-warnings=0` (0 errors, 0 warnings),
`tsc --noEmit`, gallery unit tests (`8/8`), Atlas integration test
(`tests/gallery.integration.mjs`, all 10 acceptance criteria), Chromium E2E test
(`tests/gallery.browser.mjs`, desktop `1440px` + mobile `390px`: upload, lightbox, share link,
isolated guest view/upload, moderation approval, link revocation, zero overflow), and
`next build` (56/56 routes).

**Still pending:** Original OpenAPI specification for REST endpoints, live Cloudflare R2
adapter + credentials + CORS (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`), resized
thumbnail generation (`sharp` or Cloudflare Images), Phase 2 (`G4`) thank-you message & email
distribution campaign, and production deployment (not deployed without approval).

### Wedding Photo Gallery backend foundation (G3 Phase 1)

**In progress locally · REST endpoints & UI pending OpenAPI & Stitch designs · 2026-12-28**

Implemented the independent server-side core for **Wedding Photo Gallery (`G3`)** without
modifying Vendor Discovery (`F2`), Password Reset, or any live production routes:

- **Model & indexes:** `src/modules/gallery/photo.model.ts` (`photos` collection with
  `STAGED`/`PENDING`/`APPROVED`/`REJECTED`/`DELETING`, event ID as album ID, unique
  `{ weddingId, uploadId }`, non-TTL `purgeAt`) and `scripts/photo-indexes.mjs` (applied to
  `make_my_marriage_dev`).
- **Validation & sanitization:** `src/modules/gallery/photo.schema.ts` and
  `src/modules/gallery/image-processor.ts` (zero-dependency magic-byte validation for
  JPEG/PNG/WebP, 10 MB & 40 MP caps, EXIF/GPS/XMP/COM/`eXIf`/`tEXt` metadata stripping,
  dimension checks). Thumbnail resizing hook is isolated so `sharp` or Cloudflare Images can
  be plugged in once approved.
- **Storage adapter:** `src/server/integrations/r2/storage.ts` defining the private R2
  interface with a **dev/test-only mock adapter** (hard-disabled when `NODE_ENV=production`
  or `VERCEL=1`).
- **Repository & service:** `src/modules/gallery/photo.repository.ts` and
  `src/modules/gallery/photo.service.ts` enforcing wedding isolation, team direct publish vs
  guest `PENDING` review, idempotent `uploadId` retries, atomic first-decision-wins
  moderation, short-lived signed read/download URLs (`APPROVED`-only for guests), separate
  `GALLERY` share links (revocation + expiry), immediate denial after `galleryEndAt` (no
  deadline computed when wedding date is unknown), and cleanup that retains Atlas keys until
  object deletion succeeds.

Verified: `prettier --check .`, `eslint . --max-warnings=0` (0 errors, 0 warnings),
`next typegen && tsc --noEmit`, gallery unit tests (`8/8`: `image-processor` + `photo.schema`),
and MongoDB Atlas integration test (`tests/gallery.integration.mjs`, covering all 10 acceptance
criteria including concurrent moderation, cross-wedding isolation, metadata stripping,
revocation/expiry, invalid uploads, retries, and simulated storage delete outage).

**Pending:** Original OpenAPI specification for REST endpoints, Stitch Photo Gallery UI
screens, live Cloudflare R2 credentials/adapter + CORS, thumbnail resizing decision, browser
tests, and Phase 2 (`G4`) thank-you distribution emails.

### Vendor Discovery (F2)

**Paused locally · 2026-12-28** *(Google Cloud billing verification under review)*

Implemented the desktop, mobile and search states from the
[Stitch project](https://stitch.google.com/projects/13048191472359341080).
Verified team members can use quick picks or enter a service and locality.
The server can request Places listings with optional contact details, ratings and
directions. Empty results and provider failures retain the Google Maps fallback.

Four unit tests passed with simulated responses and no live provider calls.
Chromium verified the keyless flow, single form after navigation, Maps URL and
layout at 1440px and 390px, plus signed-out redirection. Type checking, formatting,
focused lint and the production build passed. Repository lint reports 12 existing errors.
Live listings, the REST endpoint, coordinate search and deployment remain pending.

### Custom domain (`makemymarriag.me`), Resend DNS & Google Sign-In

**Live & verified · 2026-12-28**

Connected custom domain **`https://makemymarriag.me`** (GitHub Student Developer Pack / Namecheap):

- **Vercel:** Added `makemymarriag.me` (`A @ → 216.198.79.1`), SSL active (`HTTP/2 200`),
  updated `APP_ORIGIN=https://makemymarriag.me` and redeployed.
- **Resend:** Added DKIM, SPF (`rsend` / `send`), and DMARC records on Namecheap; domain
  status is **`Verified`** (`RESEND FORGE: Ready`). Updated
  `RESEND_FROM="Make My Marriage <noreply@makemymarriag.me>"` so verification codes,
  invitations, reminders, and schedule updates can deliver to **any** email address.
- **Google Sign-In:** Added `https://makemymarriag.me` origin, callback URI, and authorised
  domain on the `Make My Marriage Sign-In` OAuth client (`In production`).
- **Homepage:** Added **Continue with Google** CTA for signed-out visitors and changed the
  signed-in hero button to **Go to dashboard →** (`ccf62a4`).

### Vercel deployment & Google Sign-In (OIDC)

**Live & verified on Vercel · 2026-12-27**

Deployed `dev` (`4c28dda` → `4f0d83b` → `8796b4b`) to **`https://make-my-marriage-pi.vercel.app`**
with MongoDB Atlas (`0.0.0.0/0` network access), `APP_ORIGIN`, Resend email verification
(`?verified=1`), live `/privacy` & `/terms` pages, and Google OAuth publishing status set to
**In production**. **Verified live:** clicking **Continue with Google** on
`https://make-my-marriage-pi.vercel.app/login` signs users straight into their verified account
with 1 click (`openid email profile` only, kept strictly separate from Gmail sending).

Implemented **Continue with Google** (OIDC authorization code flow with PKCE `S256`, `state`,
`nonce`, and `openid email profile` scopes only — kept strictly separate from Gmail sending):

- Added optional `passwordHash` and `googleSub` (`select: false`, unique partial index in
  `scripts/auth-indexes.mjs`) on `users`.
- Added `GET /api/v1/auth/google` and `GET /api/v1/auth/google/callback` in
  `src/app/api/v1/auth/google/`, backed by `src/server/integrations/google/auth.ts` using
  `GOOGLE_AUTH_CLIENT_ID` and `GOOGLE_AUTH_CLIENT_SECRET`.
- Safe account linking in `findOrLinkGoogleUser`: links to verified accounts matching the
  verified Google email, rejects conflicting `googleSub` links, and clears any unverified
  `passwordHash`/`verification` before linking to prevent pre-account takeover.
- Wired the existing **Continue with Google** button in `AuthForm` and surfaced clear error
  banners on `/login` for `unavailable`, `cancelled`, `conflict`, and `error`.
- Added `/privacy` and `/terms` pages (`8796b4b`) required to publish the Google OAuth consent
  screen.

Remaining optional setup: add `GOOGLE_AUTH_CLIENT_ID` & `GOOGLE_AUTH_CLIENT_SECRET` to local
`.env.local` for localhost testing, and rotate/delete the previously exposed `Make My Marriage
Gmail` client secret before ever activating live Gmail sending.

### Reminders & Event-Update Emails (I5)

**Complete · Verified locally against MongoDB Atlas (mocked provider) · 2026-12-27**

Extended `mailBatches`, `preview.ts`, `preview.service.ts`, `email.ts` and `mail.service.ts`
to support `REMINDER` and `UPDATE` campaigns alongside `INVITATION`:

- **`REMINDER`:** Includes only unanswered (`PENDING`) functions from a previously `Sent`
  `INVITATION`. Excludes unsent/failed families (`Invitation not sent yet`) and fully
  answered families (`Already responded`). Rechecks live replies immediately before dispatch
  in `sendNext` so newly answered functions are dropped and fully answered households are
  marked `Skipped` (`All invited functions answered`).
- **`UPDATE`:** Requires one or more affected wedding functions (`eventIds`), shows current
  saved dates/times/venues, preserves existing RSVPs, and enforces **`ADMIN`-only** access
  (`403 ADMIN_ONLY`) when any selected function is on its local day or `IN_PROGRESS` —
  rechecked across preview, confirmation, dispatch and retry.
- **History isolation:** `invitationHistory` tracks only `INVITATION` batches so sending a
  reminder or schedule update never overwrites a family's invitation status column.
- **UI:** Added **Invitation / Reminder / Schedule update** campaign mode switcher and
  header quick actions in `InvitationsView`, affected-function checklist for `UPDATE`,
  purpose-aware copy/previews in `InvitationReview` (surfacing exact `403`/`400`/`409`
  errors), purpose badges in `CampaignPanel`, and an **Email update →** shortcut inside the
  Wedding Day Mode confirmation banner (`/day` → `/invitations?purpose=UPDATE&eventId=...`).

Verified with Prettier, ESLint (`--max-warnings=0`), TypeScript type checking, production
build, unit tests (`src/modules/mail/preview.test.mjs`, 6/6) and all 4 MongoDB mail suites
(`gmail-connection`, `mail`, `mail-campaigns` and the new `tests/mail-i5.integration.mjs`
covering the PRD `I5` example, live reply recheck, partial reply drop, RSVP preservation,
`ADMIN`-only live-day guards and cross-wedding isolation).

### Resumable bulk email campaigns (E1–E3)

**Complete · Verified locally & live 2-family Resend test · 2026-12-27**

Extended `/invitations` and `mailBatches` from single-family sends to confirmed, resumable
campaigns of up to 1,000 deduplicated households chunked into batches of up to 50 individual
emails (`sequence: 1..N`). Added `selectionDigest`, `batchCount`, `retryOfCampaignId` and
safe `errorReason` fields on `mailBatches` while preserving full backwards compatibility
with single-family sends.

Added `GET /api/v1/mail`, `GET /api/v1/mail/[id]`, `GET /api/v1/mail/[id]/recipients`
(status-filtered & paginated) and `POST /api/v1/mail/[id]/retry` (retries only confirmed
`Failed` recipients in a new campaign). `POST /api/v1/mail/[id]/next` enforces sequential
atomic lease claims, rechecks eligibility right before each family, persists each outcome
immediately to MongoDB, revokes links on rejection, and flags uncertain/timeout outcomes as
`Needs review` without auto-retrying.

Updated `InvitationReview` for multi-family **Confirm & send (N)** with live batch progress
and **Pause after current batch**, and added `CampaignPanel` on `/invitations` with
**Resume sending**, **Pause**, **Retry failed**, **View recipients** modal, segmented
progress bar (showing `Sent`, `Needs review`, `Failed` and `Skipped` proportions) and
5-second polling for active `PROCESSING` campaigns. Polished `/invitations` email wrapping
with `<wbr />` before `@` and a wider desktop email column.

Formatting, lint (`--max-warnings=0`), strict type checking, production build (45/45 routes),
mail unit tests (4/4) and all 3 MongoDB mail suites (`gmail-connection`, `mail`, and
53-household `mail-campaigns`) passed. In a live 2-family Resend test on 2026-12-27, the
primary address received the personalised 5-function invitation in Gmail and the `+` alias
was cleanly marked `Failed` in both the table and campaign panel with **Retry failed (1)**
ready; the organiser dashboard also visually confirmed the previously saved 5 attending
RSVPs. Reminders and event-update (`I5`) emails remain next.

### Gmail invitation sender (Step 5.5.3)

**Local integration verified with simulated Google responses · 2026-12-27**

The Gmail option supports sending from a personal account without purchasing a custom domain.
The local setup command checks OAuth state, a browser cookie, PKCE and verified Google identity.
The matching team account can use Gmail for existing single-family invitations. Batches retain
their original provider. Failed token refresh leaves the invitation pending. Ambiguous outcomes
require review. Resend remains available through configuration.

Six mail tests passed, including a loopback callback with mocked Google exchange, synthetic
weddings, concurrent sends and timeout handling. The invitations browser test used intercepted
delivery. Formatting, type checking, lint (`eslint . --max-warnings=0`, 0 errors/warnings as
of 2026-12-27) and build passed. Live Gmail authorisation and a real Gmail API send are
pending. Google Testing refresh tokens expire after seven days. Localhost RSVP links still
require a public origin for remote guests.

### Individual invitation email (Step 5.5.3)

**Resend delivery to a Gmail inbox and guest RSVP verified · 2026-12-27**

One eligible family can receive a personalised or general invitation with its own private
RSVP link. Confirm & send queues the reviewed selection through `POST /api/v1/invitations/send`.
The browser calls `POST /api/v1/mail/{id}/next` for sequence one. MongoDB stores the claim,
provider key, result and acceptance time. Identical reviews reuse the campaign. Changed
details stop dispatch. Manual link replacement revokes email links too. The dashboard
tracks send status separately from attendance. Sent means Resend accepted the request.

Installed the mail indexes in development. Production build, types, formatting, focused mail
lint, household unit tests and Chromium checks passed. MongoDB tests with two synthetic
weddings and mocked Resend covered concurrent sends, scope, RSVP token exchange, stale data,
rejection and uncertain outcomes. Chromium intercepted dispatch.

In a separate live test on 2026-12-27, the user shared a Gmail inbox screenshot showing
the personalised greeting, wedding date and function list. The guest opened the emailed link and saved replies.
A read-only development database check confirmed one sent invitation and five attending
responses for the same household. The organiser dashboard still needs a visual check.
Full lint still reports 11 existing React hook errors.

Use a public HTTPS origin for guest access. Localhost links work only on the host machine.
Multiple families remain preview-only. Uncertain sends require manual reconciliation.
Automated retries, encrypted retry snapshots, delivery tracking and reminders are deferred.

### Invitation preview and confirmation (Step 5.5.2)

**Completed · Verified locally · 2026-12-27**

The review screen uses `POST /api/v1/invitations/preview` to check the current wedding,
deduplicate household IDs, identify exclusions and show each eligible family’s assigned
functions. General cards omit the greeting. Confirm selection rechecks the preview and
requires another review if details changed. Back keeps the selection. Confirmation lasts
only for this review. No email, queue entry, private link or persistent campaign is created.

Production build, type checking, formatting, focused lint, household and preview unit tests
passed. The localhost-only Chromium preview run covered recipient switching, assigned
functions, exclusions, retry, changed eligibility, confirmation and responsive layouts.
The remaining private-link tests were outside that run. Full lint still reports 11
existing React effect errors. Resend delivery is planned for Step 5.5.3.

### Invitations dashboard and recipient selection (Step 5.5.1)

**Completed · Verified locally · 2026-12-27**

The dashboard uses the wedding’s existing households, functions and per-function replies.
Teams can search, filter, page through families, add or edit a family, issue a private
link and select eligible recipients across pages. A basic preview shows only the chosen
family’s functions. Selections stay in the page until navigation or refresh.

Filtering by function shows that function’s RSVP. Clearing the filter restores the
household summary. The team-only preview selector includes email addresses to distinguish
families with the same name. Invitation cards omit email addresses.

Guest Management and Invitations disable link creation and replacement when a family has
no active functions. The server checks again before replacing a link, so a stale request
leaves the previous link and guest sessions intact. Families without email can still
receive a manual link for active functions.

The full email review and confirmation flow, delivery history and sending remain pending.
Sent and failed counts start at zero. A private link or RSVP does not mean an email was sent.

All 122 local QA checks passed, including the 13 previously failing checks. Malformed
email domains are rejected on save and excluded from recipient selection. Long family
names wrap across six Chromium viewport sizes from 320 to 1440 pixels. After a simulated
read failure, Try again fetched the restored list without a browser refresh.
All five automated household and invitation tests passed, including checks for mixed
replies, same-name recipients and removal of the last invited function. Formatting,
type checking and the production build passed. Repository lint still reports 11
existing React effect errors.

### Sidebar responsiveness, icon polish and full-app Chrome QA

**Complete · Verified locally · 2026-12-25**

Completed a full 12-section end-to-end Chrome manual QA pass covering the homepage, auth,
onboarding, countdown (`P1`), templates, Events (`P4`), Upcoming Events (`P2`), Tasks (`P5`),
Important Alerts (`P3`), Team Members (`W3`), Households & RSVP (`I1–I5`), Expenses (`F1`),
Wedding Website (`G1`), Live Streaming (`G2`), Admin Wedding Day Mode (`F3`) and mobile
(`390×844`) layouts.

Fixed the reported sidebar defects: replaced the missing `live_tv` ligature (`L`) with a
shared inline TV/play SVG (`LiveStreamIcon`), added `loading.tsx` skeletons (`WorkspaceLoading`)
across all 9 workspace routes, replaced redundant sequential `readSetup` calls on 8 sub-pages
with parallel `readWorkspaceMeta` reads, and surfaced the Admin-only **Wedding Day Mode** link
consistently across all workspace sidebars (`AdminDayModeLink`). Also fixed `/day` showing
`"Wedding today"` on future wedding dates (now `"Wedding day"`), updated `/day` cards
immediately upon publishing a delay, wrapped the mobile `/onboarding` quick-links bar to
prevent clipping, and enabled the Overview **Add guest** / **Add guest family** actions.
Synthetic QA accounts were removed from the dev database. Pending code review before commit.

### Wedding website and YouTube Live (G1–G2)

**Complete · Verified locally · 2026-12-25 · [`0ed3ec3`](https://github.com/logicube-x/make-my-marriage/commit/0ed3ec3)**

Verified weddings can configure a private website draft, choose template (`classic`,
`minimal`, `royal`) and theme (`forest`, `marigold`, `ivory`), preview live changes and
publish an immutable snapshot at `/website`, backed by `GET`/`PUT /api/v1/site`,
`POST /api/v1/site/publish` and `GET /api/v1/guest/site`. Added a unique partial index on
`weddings.site.slug` via `pnpm db:wedding-indexes` (run on dev Atlas). Slugs identify a
page but grant no access; draft edits remain invisible to guests until republished.

Teams can configure an Unlisted YouTube Live URL, toggle **Watch live** visibility and
manage revocable `STREAM`-only guest links at `/live-streaming`, backed by
`GET`/`PUT /api/v1/stream`, `GET`/`POST /api/v1/links`, `DELETE /api/v1/links/[id]` and
`GET /api/v1/guest/stream`. Stream-only links open at `/watch#token=...` and are strictly
denied (`403`) on invitation, site and RSVP endpoints. Invited families on `/invite` now
see the published site theme, intro, thank-you note and live **Watch live** strip when
enabled. Hiding the stream omits `youtubeId` from guest responses and displays the privacy
warning regarding forwarded Unlisted links. Hero photo upload awaits R2 storage.
Formatting, lint, strict type checking, production build (41/41 routes), unit tests (21/21),
Website/Live Streaming, Households, Wedding Day Mode and Expenses integration tests, and
full desktop + mobile Chromium manual QA passed (fixed closed `<dialog>` `open:flex`
occlusion on `/day`, replaced missing Material Symbols ligatures with inline SVGs, updated
immediate post-onboarding Admin sidebar role, fixed `/website` mobile heading wrap and
added same-tab `hashchange` handling on `/watch`).

### Admin Wedding Day Mode (F3)

**Complete · Verified locally · 2026-12-24 · [`0ed3ec3`](https://github.com/logicube-x/make-my-marriage/commit/0ed3ec3)**

Admins can coordinate the wedding-day schedule at `/day`, backed by `GET /api/v1/day` and
`PATCH /api/v1/day/events/[id]`. Access is strictly restricted to `ADMIN` members:
Organisers receive `403 ADMIN_ONLY` on direct API requests and see a calm restricted card
at `/day`.

Admins can step across dated wedding functions in the wedding's time zone, update live
status (`Scheduled`, `In progress`, `Completed`) and publish time/date delays via the
native `<dialog>` drawer. Delays recompute `startsAt`, preserve all other functions and
existing guest RSVPs, appear immediately on `/invite`, and return `affectedCount` with a
direct link to `/guests?eventId=...`. While visible, `/day` auto-refreshes every 15 seconds,
pauses in the background, and keeps the last loaded schedule with a Retry action if refresh
fails. Email delay announcements await Resend configuration. Formatting, lint, strict type
checking, production build (32/32 routes), unit tests (19/19) and Wedding Day Mode, Events,
Expenses and Households integration tests, and Chromium manual QA passed.

### Expenses — actual payments ledger (F1)

**Complete · Verified locally · 2026-12-24 · [`0ed3ec3`](https://github.com/logicube-x/make-my-marriage/commit/0ed3ec3)**

Verified weddings can record, edit, filter, paginate and remove actual completed INR
payments at `/expenses`, backed by `GET`/`POST /api/v1/expenses` and
`PATCH`/`DELETE /api/v1/expenses/[id]`. Amounts are entered as decimal INR, parsed with
string arithmetic to avoid floating-point drift and stored as positive safe integer paise
(`amountPaise`). The ledger tracks actual spending only—no budgets, remaining balances or
"who owes whom" settlements.

Added the `expenses` collection (`pnpm db:expense-indexes`, run on dev Atlas) with unique
`[weddingId, requestId]` idempotency and `[weddingId, paidAt: -1, _id: -1]` cursor-paging
indexes. Identical `POST` retries return `200` without duplicating, reused keys with
different details return `409 REQUEST_CONFLICT`, and distinct keys allow matching payer and
amount entries. `PATCH` and `DELETE` enforce optimistic `rev` checks (`409 REV_CONFLICT`
with `currentRev`), `DELETE` requires `{ rev, confirm: true }` and returns `204`, and
method filters plus cursor pagination always preserve the full wedding `totalPaise` and
`paymentCount`.

Wired real `/expenses` links across workspace sidebars and the mobile Overview quick link.
Formatting, lint, strict type checking, production build (30/30 routes), unit tests (17/17)
and all 6 MongoDB/HTTP integration suites, plus Chromium manual QA passed.

### Households, private links and guest RSVP (I1–I5)

**Complete · Verified locally · 2026-12-24 · [`abf6498`](https://github.com/logicube-x/make-my-marriage/commit/abf6498)**

Verified weddings can add, edit, search, filter and remove households at `/guests`, choose
`GENERAL` or `NAMED` card wording, preview selected functions, generate/replace unique
private `/invite#token=...` links and track household RSVP totals per function. Added the
`households` collection (`pnpm db:household-indexes`, run on dev Atlas), reusing
`accessGrants` (`kind: 'FAMILY'`) and `sessions` with a strictly separate
`__Host-mmm-guest` cookie and `scope=GUEST` CSRF tokens.

Guests open `/invite#token=...` (fragment stripped immediately), see only their invited
functions and reply independently (`Attending` / `Not attending`). `GENERAL` cards omit
`contactName`, and emails are excluded from all guest responses. Replies use atomic
array-element updates supporting idempotent same-answer replay and `409 REV_CONFLICT`.
Replacing or deleting a link immediately invalidates the old link and open guest sessions
while preserving replies on replacement. `/events` and `/events/[id]` now display real
household RSVP totals.

Formatting, lint, strict type checking, unit tests (14/14), all 6 MongoDB/HTTP integration
suites, `test:onboarding:browser` and a full Chromium QA pass (including edit `rev`
conflict handling, `404` on RSVPs for removed events, `Referrer-Policy: no-referrer`,
same-tab `#token` exchange, inline `noValidate` form alerts, consistent summary counts,
guest-facing `401` error alerts, cross-scope denial and cross-wedding isolation) passed.
Batch email sending (`E1–E3`) remains pending Resend credentials; links are copied
manually from `/guests`.

### Team members and invitations (W3)

**Complete · Verified locally · 2026-12-24**

Verified weddings can view active team members, create 7-day single-use invite links,
revoke pending invites and remove helpers at `/team`, backed by `GET /api/v1/members`,
`DELETE /api/v1/members/[id]`, `POST /api/v1/team/invites`, `DELETE /api/v1/team/invites/[id]`
and `POST /api/v1/team/accept`. Invited recipients accept via `/team/accept#token=...`
(fragment stripped immediately from browser history).

Added `src/modules/access/access-grant.model.ts` (`accessGrants` collection) and ran
`pnpm db:access-indexes` on the development database. Acceptance and removal run inside
MongoDB transactions serialised by `weddings.teamRev`: founding Admins can invite until an
Organiser joins, after which only Organisers manage the team; the last Organiser is
protected (`409 LAST_ORGANISER`); removing a member unassigns their tasks, bumps
`sessionVersion` and deletes their active sessions immediately.

Formatting, lint, strict type checking, production build (22/22 routes), unit tests
(12/12) and auth, onboarding, Events, Tasks and Team integration tests passed. Invite links
are returned once for manual sharing until Resend delivery is configured.

### Task management and important alerts (Step 5.4 / P3 & P5)

**Complete · Verified locally · 2026-12-24**

Verified weddings can create, edit, assign, filter, complete/reopen and delete tasks at
`/tasks`, backed by `/api/v1/tasks` and `/api/v1/tasks/[id]`. Tasks can link to active
events and team members within the same wedding. Completing or reopening updates
`completedAt`; changing a due date sets `dueMode: MANUAL`, while clearing sets `NONE`.
Wedding date edits still recalculate only pending `AUTO` tasks.

`/events` displays real `pendingTaskCount` per function and `/events/[id]` shows linked
tasks with inline completion toggles. The Overview dashboard (`/onboarding`) shows real
**Important alerts (`P3`)** for overdue pending tasks and clears them immediately once
completed. Completing a task alongside an active event promotes the wedding from `DRAFT`
to `ACTIVE`.

Consolidated `Task` into `src/modules/tasks/task.model.ts` (replacing
`src/modules/onboarding/planning.model.ts`). Formatting, lint, strict type checking,
production build, unit tests (10/10) and auth, onboarding, Events, Tasks and Chromium
browser integration tests passed. Pending photo approvals and schedule-change alerts
will join Important Alerts once Media and Invitations ship.

### Event management and upcoming events (Step 5.3 / P2 & P4)

**Complete · Verified locally · 2026-12-24**

Verified weddings can list, create, edit and soft-remove individual functions at `/events`,
open each function's mini-dashboard at `/events/[id]` and see upcoming scheduled functions
on the Overview dashboard at `/onboarding`. The REST endpoints under `/api/v1/events`
enforce verified session access, Origin/CSRF checks, wedding-scoped queries, strict input
validation (rejecting `status`, `weddingId` and unknown fields), GeoJSON `[longitude, latitude]`
venue coordinates, atomic revision conflicts (`409 REV_CONFLICT`) and live-day schedule
edit protection (`403 LIVE_CHANGE_FORBIDDEN`).

`WeddingEvent` moved to `src/modules/events/event.model.ts` as the single schema for the
`events` collection, shared with onboarding template creation. Formatting, lint, strict
type checking, production build, Events/countdown unit tests, auth, onboarding and Events
MongoDB integration tests passed. Browser checks covered `/onboarding` flows. Task linking,
household RSVP totals, photo albums and Admin Wedding Day Mode remain pending.

### Save wedding functions and checklist tasks (Step 5.2)

**Complete · Verified locally · 2026-12-24**

**Create my wedding plan** now writes the selected functions and optional tradition-wide
checklist. Expand **Saved plan** on the dashboard to review them. Older preview selections
were held only in memory. Existing users can apply a template through **Change template**.

Verified weddings save events and tasks in the same transaction as setup. Reapplying adds
missing items by function name and task key. Changing or skipping a template keeps prior
work. Local auto-login users keep function names and checklist keys in their private draft.
New tasks default to seven days before the wedding. Pending automatic deadlines follow
date edits and remain empty without a date. Manual dates and completed tasks stay fixed.

Ran the updated wedding index migration on the development database. Formatting, lint,
type checking, production build, countdown, auth, onboarding and Chromium tests passed.
Checks covered reload, retry, concurrent saves, isolation between weddings, local drafts,
custom functions, disabled checklists, duplicate prevention and deadline changes.
Individual task and event editing is outside this milestone.

### Wedding template suggestions (Step 5.1)

**UI preview · Verified locally · 2026-12-24**

After choosing Hindu, Muslim, Christian, Sikh or Jain, select **Review suggestions**.
Reviewers can select functions individually or in bulk, add custom functions, preview
the tradition’s checklist or turn it off. Each tradition keeps its own choices while
navigating back and forth. Starting with a blank plan clears the tradition.

At this stage, only setup was saved. Function and checklist previews reset on refresh.
Step 5.2 added persistence.

Chromium checks covered all five traditions at widths from 320 to 1280 pixels, duplicate
names, returning to a draft, a failed save and retry, reload and a blank plan.
Formatting, lint, type checking, countdown tests and MongoDB auth and onboarding tests passed.

### Dashboard wedding countdown (P1)

**Complete · Verified locally · 2026-12-24**

The dashboard shows the couple, wedding date and remaining calendar days. It refreshes
at midnight in the wedding’s time zone, when a tab resumes and after a date edit.
An empty date shows “Date to be confirmed”. The banner shows “Wedding today” on the
day and “Celebration complete” afterwards. The homepage demo still uses sample data.

Unit tests covered leap day, time zones and both daylight-saving transitions. Chromium
checks covered 320, 390, 768 and 1280 pixel widths, midnight in Sydney, clearing the
date and setting a new one. The authentication and onboarding MongoDB tests, formatting,
lint, type checking and production build passed. No deployment or database migration
was needed for local verification.

### Onboarding stabilisation (Step 4.4)

**Complete · Verified locally · 2026-12-23**

Skipping wedding details during an edit preserves the saved names, date, time zone and
retention deadlines. The form and server allow edits on or after the wedding day when the
date and time zone stay unchanged. Contact and gallery deadlines use the offset at local
midnight, including on daylight-saving transition days.

Creating the first membership rotates the current session in the same MongoDB transaction
and preserves its expiry. Other sessions for that account require a new sign-in.
Local development drafts keep their existing session and have no membership.

Formatting, lint, type checking, production build and both MongoDB integration suites passed.
Regression checks covered rollback on revocation, rejection of old sessions, both Sydney
clock changes and edits after the wedding. Chromium verified the new cookie, a second save
without reloading, skipping details and wedding-day edits at phone and desktop widths.
See the [test instructions](../README.md#save-and-resume-wedding-setup).

Verification used the local server and development database. Existing deadlines recalculate
on the next setup save. No existing records were migrated.

### Save wedding setup and resume the dashboard

**Verified locally · 2026-12-23**

Completing Step 3 saves the creator, couple, optional date, time zone and selected or
skipped tradition. The dashboard restores them on refresh and after signing in again.
Verified accounts create a DRAFT wedding and its first membership in one transaction.
The development database has the unique userId and weddingId/role membership indexes.
Local auto-login saves a separate private draft on the user without assigning membership.
The form uses a Next.js Server Action. No new public REST contract was introduced.

Verified refresh, logout and login, date changes, Cancel, template removal and restoration,
and a conflicting second tab in the in-app browser. The MongoDB onboarding test checked
two independent verified weddings, scoped page reads, blank setup, simultaneous creation
and edits, retries, local drafts and deletion blocking. Authentication integration, format,
lint, type checking and production build passed. See the [setup guide](../README.md#save-and-resume-wedding-setup).

Unsaved fields before completing setup remain in memory. Local drafts do not transfer
to verified accounts. Deployment, invitations and generated events and tasks remain pending.

### Wedding details, tradition selection and first-time dashboard

**UI preview · 2026-12-23**

Continue now opens wedding details from role selection. Names and date are optional.
The date field checks for a future day in the selected time zone. Choosing **Date not
decided yet** leaves the date out of the preview. Users can choose one of five
traditions or skip the template. Back preserves input. The dashboard reflects the
entered details and template. Date and detail edits open on the dashboard. Saving
preserves the selected or skipped tradition. Cancel discards edits. Refresh resets the preview.
Event, task, team, guest and photo actions remain unavailable.

Checked all three new screens in Chromium at nine widths from 320 to 1440 pixels.
Verified date errors, changing the time zone, all five selections, Back, Skip, editing
from the dashboard, cancellation, tradition retention, refresh and cross-tab logout.
Onboarding sent no API writes.
The authentication integration test, formatting, lint, type checking and production
build passed.

### Wedding onboarding — role selection (Step 4.1)

**UI preview · 2026-12-23**

`/onboarding` follows the desktop, tablet and mobile Stitch designs. The first of three
steps starts with no selection. Choosing bride, groom or family member enables Continue.
This initial preview stopped at role selection. The next UI milestone connected it to
wedding details.

Checked the account link, keyboard navigation, touch selection, preview message, refresh
and cross-tab logout in Chromium. Checked layouts at nine widths from 320 to 1440 pixels.
The MongoDB authentication integration test covers signed-in access and redirecting a
revoked session to login. The integration test, formatting, lint, type checking and
production build passed.

### Authentication review and session updates across tabs

**Testing and code review complete · 2026-12-23 · [`a007b55`](https://github.com/logicube-x/make-my-marriage/commit/a007b558fe689037bf07b85d7e8b13a971571236)**

The homepage header and footer now reflect the same sign-in state. After signup or login,
other open login tabs go to `/account`. Signing out returns open account tabs to `/login`
and restores the homepage sign-in and planning links. Tabs recheck the session when they
become visible or are restored from the browser cache.

Verified signup, login and logout across three Chromium tabs with a temporary account.
The MongoDB integration test passed, including the new footer checks before and after
logout. Formatting, linting, type checking and the production build passed.

### Immediate sign-in during development

**Verified locally · 2026-12-23**

With `AUTH_DEV_AUTO_LOGIN=1`, local signup opens the account page without a verification code.
Users who previously stopped at verification can sign in with their original password.
The email stays unverified and the local session grants no wedding membership.
Production still requires email verification.

Tested signup, confirmation, refresh, wrong passwords, duplicate registration and sign-out
in Chromium and against the development MongoDB database. A local production build rejected
the development session and required email verification. Formatting, lint, types and build passed.

### Email authentication and MongoDB sessions

**Verified locally · 2026-12-23 · [`09ee9ce`](https://github.com/logicube-x/make-my-marriage/commit/09ee9cebd444e986474cf55ca63e09b1e3cd0ae9)**

Connected signup, verification, login, identity lookup, CSRF and logout through the REST
endpoints in the API design. Applied the authentication indexes to the development database.
Passwords use Argon2id. One-time verification codes expire after 15 minutes. The browser
receives an HttpOnly cookie and MongoDB stores a digest for each seven-day session.

Tested with synthetic accounts on the development database. Covered simultaneous verification,
duplicate signup, incorrect credentials, session rotation and expiry, version revocation,
rate limits, origin and CSRF checks. Tested the forms, refresh persistence, protected account
page and sign-out from the homepage and account page in Chromium. Formatting, lint, type
checking and the production build passed. Resend delivery and deployed cookies remain untested.
See the [setup guide](../README.md#email-accounts-and-sessions).

### Sign-up interface

**UI preview · 2026-12-23**

Linked `/signup` and `/login` in both directions. The desktop sign-up page follows its own
Stitch design with a wider form and a compact wedding preview. Phone and tablet layouts
adapt the matching login designs. Sign-up checks for a full name, a valid email address
and a password of at least eight characters. This length check applies only to sign-up.
This initial UI milestone used preview actions. Email registration was connected later.

Compared both desktop pages and the tablet and phone login layouts with Stitch in Chromium.
Checked eight widths from 320 to 1440 pixels, keyboard input, validation, password visibility,
navigation and loading and error previews. Verified that form submission sent no credentials.
Verified the homepage links with desktop clicks and mobile taps. Formatting, linting, type
checking and the production build passed.

### MongoDB connection

**Local connection verified · 2026-12-23**

Added a server-only Mongoose connection with a bounded pool and a read-only `pnpm db:check`
command. Mocked checks covered missing configuration, concurrent requests, retries and reopening
after close. Formatting, linting, type checking and the production build passed.

The local Atlas ping passed. Two concurrent calls shared one connection to the configured
development database. This initial connection check did not exercise record access or writes.

### Login interface (Step 3.1)

**UI complete · 2026-12-23**

Built the responsive login page from the four Google Stitch designs. The form validates email
and password input locally, focuses the first invalid field and supports showing or hiding the
password. Guests see guidance to use their private invitation link. The desktop wedding panel
uses sample data.

This initial UI milestone used preview actions. Email sign-in was connected later.
In development, use `/login?state=loading` or replace `loading`
with `invalid-credentials`, `unverified`, `network` or `rate-limited` to review the other states.

Compared the desktop, tablet and phone layouts with Stitch. Checked eight viewport widths
from 320 to 1440 pixels in Chromium, keyboard navigation, validation, password visibility,
preview states and links back to the homepage. Formatting, linting, type checking and the
production build passed.

### Public homepage

**Completed · 2026-12-23 · [`81ac9bc`](https://github.com/logicube-x/make-my-marriage/commit/81ac9bccea239c652962dd8de815c756a12a44f3)**

Built the responsive homepage from the Google Stitch design. Visitors can use the mobile menu,
switch between five dashboard preview tabs and expand eight FAQs. The preview uses sample data
and does not save changes.

Compared the layout with Stitch at desktop, tablet and phone widths. Verified the menu, keyboard
navigation, preview tabs and FAQs in a browser. Formatting, linting, type checking and the
production build passed.

### Project scaffold

**Completed · 2026-12-20 · [`c2cef27`](https://github.com/logicube-x/make-my-marriage/commit/c2cef27505717685e18f6d8b05f65d77a89fd3a8)**

Set up Next.js App Router, React, strict TypeScript and Tailwind CSS. Specified Node.js 24 and pnpm 12.30.1,
configured ESLint and Prettier, and added the [local setup guide](../README.md) and design
documents.

The development server returned HTTP 200 for the placeholder homepage, and the Tailwind styles
loaded successfully. No database or provider credentials were required.
