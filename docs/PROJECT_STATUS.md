# Make My Marriage project status

## Current status

Wedding onboarding through Step 4.4 is complete and verified locally. **Open dashboard**
on the account page returns to the saved wedding at `/onboarding`. Verified accounts
create a wedding and membership on completion. Local auto-login accounts save a private
development draft. The dashboard still shows placeholders for planning tools.
Generating functions and tasks from templates is pending.

Testing and code review are complete for email signup, login, logout and MongoDB Atlas
sessions. Open tabs update when the user signs in or out. Local signup signs users in
immediately and shows a confirmation at `/account`. Production requires email verification.

Live email delivery and deployed session cookies still need verification. Google sign-in,
password recovery and the remaining planning tools are pending. The homepage demo uses sample data.

## Milestone log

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
