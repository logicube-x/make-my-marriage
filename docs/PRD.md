**MAKE MY MARRIAGE   PRODUCT REQUIREMENTS     /     V1.1**

# Make My Marriage

Product Requirements Document (PRD), revision 1.1 for the first release. This edition incorporates the decisions in System Architecture V1 dated 19 December 2026.

### What families need

A couple may invite one household to three functions and another only to the reception. Each household needs the right schedule, an easy way to reply and a place to find photos. The couple and their families need one shared view of the work still to do.

### What V1 delivers

| Stage | What the team can do | What the guest can do |
| --- | --- | --- |
| **Before the wedding** | Start with incomplete details, plan functions, assign tasks, record spending, find vendors and email invitations. | Open one family invitation, see the relevant functions and reply without creating an account. |
| **On the day** | Admins coordinate events. The team shares a YouTube Live link and reviews guest photos. | Check event details, watch the live wedding and contribute photos to the right album. |
| **Afterwards** | Share approved albums and display a thank-you message. | Revisit wedding memories and find photos by event. |

### Core product rules

**One wedding per account.**  Both families work together. Only Organisers and Admins sign in. Guests follow links.

**One invitation per family.**  A single contact represents each household. RSVP totals count families, so they cannot predict the number of meals required.

**Simple expense records.**  The team records actual payments without setting a budget or calculating what relatives owe each other.

### What changed in revision 1.1

The team can sign in by email or Google, send invitations in resumable batches and pin a venue on a map. Each household can reply separately for each function. The website supports YouTube Live and the gallery has a visible expiry date.

Pages 2 to 4 cover planning and guest access. Pages 5 to 7 cover sending, the wedding day and memories. Pages 8 and 9 define retention, release boundaries and acceptance tests.

*Release 1     /     19 December 2026   Page 1*

---

**MAKE MY MARRIAGE   PRODUCT REQUIREMENTS     /     V1.1**

## 2. Wedding setup and team access

Both families share one wedding. Each team member signs in separately.

### Getting started

**W0. Sign in.**  Sign in with Google or a verified email and password. Password resets use a single-use, expiring link and end earlier sessions. Sign out to end the current session.

**W1. Create a wedding.**  Save and resume a draft before names, dates, venues or photos are final. An account linked to a wedding cannot start another one.

**W2. Choose a planning template.**  Offer Hindu, Muslim, Christian, Sikh and Jain templates. Families can rename, remove or add functions.

**W3. Add family members.**  A bride or groom starts as Organiser. A relative starts as Admin and invites the couple. Only the verified recipient can accept a team invitation. Once an Organiser joins, only Organisers can add or remove team members.

### Who can do what

| Action | Organiser | Admin | Guest |
| --- | --- | --- | --- |
| **Manage the shared plan** | Yes | Yes | No |
| **Manage invitations and expenses** | Yes | Yes | No |
| **Edit the website and stream link** | Yes | Yes | No |
| **Manage team membership** | Yes | No | No |
| **Use Wedding Day Mode** | No | Yes | No |
| **Reply for an invited household** | Via its link | Via its link | Via its link |
| **View published albums** | Yes | Yes | Yes |
| **Contribute photos** | Publish directly | Publish directly | Needs review |
| **Approve or reject guest photos** | Yes | Yes | No |

Keep at least one Organiser once the couple joins. Guests use links without signing up.

### Acceptance criteria

A removed Admin loses access immediately, including in an open session. A guest link cannot open the dashboard or expenses. An Organiser cannot start Wedding Day Mode, even through a direct link.

*Release 1     /     19 December 2026   Page 2*

---

**MAKE MY MARRIAGE   PRODUCT REQUIREMENTS     /     V1.1**

## 3. Dashboard, events and tasks

The dashboard answers three questions. How long until the wedding? Which function comes next? What needs attention?

| Dashboard area | Expected behaviour |
| --- | --- |
| **P1. Countdown** | Show days until the wedding. When the date is missing, show “Date to be confirmed”. On the date itself, show “Wedding today”. Avoid negative counts afterwards. |
| **P2. Upcoming events** | List scheduled functions in date order with time and venue when known. Keep undated functions available in the full event list. |
| **P3. Important alerts** | Highlight overdue tasks, pending photo approvals and changes to upcoming functions. Open the relevant item from each alert and clear resolved alerts. |

### P4. Event management

Create, edit and remove functions. Each event has a name, optional date, time, venue and description. Its mini-dashboard brings together the schedule, invited families, related tasks and photo album. Detailed payment records stay in Expenses.

**Venue details.**  Allow an address, landmark and optional latitude and longitude. Show a map preview before saving. Flag coordinates outside the valid range. Keep a typed address usable if the map fails. Display dates and times in the wedding’s time zone.

A change to one function must leave the other functions intact. If an invitation has already gone out, show the affected households and give the team a way to share the correction. An email already received cannot update itself.

### P5. Tasks and automatic checklist

Create, edit, assign and complete tasks. Keep the list to a task name, optional owner, due date, related function and a choice of Pending or Completed. A family can add its own tasks alongside the suggested checklist.

Keep suggested tasks undated until the wedding date is set. If it changes, recalculate only unfinished tasks with automatic due dates. Preserve completed tasks and manual dates.

For example, a suggested “Confirm caterer” task due seven days before the wedding moves by one week if the wedding moves by one week. A manually chosen deadline stays fixed.

### Acceptance example

A family creates a Reception before choosing a venue. An Admin assigns “Confirm hall” to a relative. When the task is completed, the overdue alert disappears. Adding the hall updates the Reception details and leaves the Mehendi schedule unchanged.

*Release 1     /     19 December 2026   Page 3*

---

**MAKE MY MARRIAGE   PRODUCT REQUIREMENTS     /     V1.1**

## 4. Family invitations, replies and reminders

Each family receives one email invitation for its selected functions. The card can use the same wording for everyone or include the primary contact’s name. Both versions must lead to the correct family invitation.

### From guest list to response

**I1. Create a family record.**  Manually add, edit, search or remove one contact per invited family. Save the contact’s name and email. Skip individual relatives, categories and headcounts. A missing or invalid email blocks sending to that contact only.

**I2. Choose functions and card.**  Choose a card template and the functions for each household. Preview the recipient, events and general or personalised wording. A general card leaves out the recipient’s name but keeps their event selection.

**I3. Send by email.**  Send individually or in a batch. Give every family a unique link, even for a general card. Warn that a forwarded link permits a reply. Allow the team to revoke it and issue a replacement without losing replies.

**I4. Record the RSVP.**  The guest opens the invitation without signing in and chooses Attending or Not attending for each invited function. Until the family replies, show Awaiting response. A correction replaces the previous answer without counting the family twice.

**I5. Remind families.**  The team can send reminders immediately or schedule them for daily processing. Recheck each family before sending. Include only unanswered functions from a sent invitation. Skip removed families and unsent or failed invitations.

### Example of replies by function

| Family | Functions in one email | Mehendi reply | Reception reply |
| --- | --- | --- | --- |
| **Mansuri** | Mehendi and Reception | Not attending | Attending |
| **Shah** | Reception only | Not invited | Awaiting response |
| **Patel** | Reception only | Not invited | Attending |

### Acceptance criteria

The Reception shows two attending families and one awaiting a reply. Only the Shah family qualifies for a reminder. The Mehendi shows one decline. A family without a Mehendi invitation sees no option to reply for that function.

“Not invited” describes the organiser’s view. It is never an RSVP option on a guest’s screen.

*Release 1     /     19 December 2026   Page 4*

---

**MAKE MY MARRIAGE   PRODUCT REQUIREMENTS     /     V1.1**

## 5. Sending and resuming family emails

Use one sending process for invitations, reminders, changes to an event and thank-you emails. The team can see which families still need a message and resume a send without repeating completed work.

### E1. Preview and confirm

Show the message, selected families, event details and total number of eligible recipients. Flag missing or invalid addresses individually. Count a household once even if the sender selected it twice. Previewing a message never sends it.

### E2. Send in groups of up to 50

Each email has one recipient. With 1,000 eligible families, the app prepares 20 batches of 50. The dashboard requests one batch at a time and saves progress after every batch. Repeated clicks on Send must not create a duplicate campaign.

| Status | What the team sees | Available action |
| --- | --- | --- |
| **Pending** | The family is waiting for its turn. | Continue or resume sending. |
| **Processing** | The app is checking the outcome. | Wait for confirmation. Do not send another copy. |
| **Sent** | Resend accepted the email. This does not prove it reached the inbox. | View the record. Keep RSVP status separate. |
| **Failed** | The provider rejected the send or the address needs correction. | Correct the issue and retry only the affected families. |

### E3. Recover an interrupted send

Closing the page can pause sending after the current group. Reopening it shows the saved counts and a Resume button. If delivery is uncertain, check the earlier attempt before retrying. Daily scheduled work handles due reminders and eligible retries.

**Acceptance example.**  After eight complete groups of 50 and no failures, the team sees 400 sent and 600 pending. On resuming, the first 400 receive no duplicate. If a family replies before a reminder goes out, remove the answered function from that reminder.

Email verification and password recovery go out immediately, even during a large invitation campaign.

*Release 1     /     19 December 2026   Page 5*

---

**MAKE MY MARRIAGE   PRODUCT REQUIREMENTS     /     V1.1**

## 6. Expenses, vendors and Wedding Day Mode

### F1. Record actual spending

Organisers and Admins can add, edit and remove payments. Each entry records the expense, amount in Indian rupees, payment date, who paid and the payment method. The total is the sum of recorded payments. No budget is required.

| Example payment | Paid by | Method | Amount (INR) |
| --- | --- | --- | --- |
| **Venue deposit** | Riya | Bank transfer | 30,000 |
| **Flowers** | Kabir | UPI | 8,500 |
| **Photographer** | Riya | Cash | 16,500 |
| **Total paid** |  |  | 55,000 |

Only completed payments increase the total. Reject blank amounts and amounts of zero or less. Ask for confirmation before deleting a payment.

**Acceptance check.**  Correcting the flowers entry to INR 8,000 changes the total to INR 54,500. The deposit counts once. The app does not infer the remaining venue balance or how much anyone owes Riya.

### F2. Discover nearby vendors

Use Google Places to search by service and area, for example “photographers near Surat”. Show the business name, location and available contact details. Show ratings or directions only when available. If there are no matches, let the user change the service or area.

**Acceptance check.**  A user can supply a location manually, compare available listings and contact a vendor outside the app. Viewing a listing never creates a booking or adds a payment. Vendors do not need an account.

### F3. Coordinate the wedding day

Only Admins can open and operate Wedding Day Mode. An Admin sees the day’s schedule, changes the status from Scheduled to In progress or Completed, and confirms affected families before emailing a change. Existing replies remain intact.

**Acceptance check.**  If the Reception moves from 7 pm to 8 pm, the updated time appears on its guest page. Guests see the published update. Only an Admin can use the live controls. The earlier ceremony keeps its original time.

**Refresh behaviour.**  While visible, Wedding Day Mode checks for updates every 15 seconds. On a connection failure, keep the last schedule visible with its update time and a Retry action. Refresh again when the user returns to the screen.

*Release 1     /     19 December 2026   Page 6*

---

**MAKE MY MARRIAGE   PRODUCT REQUIREMENTS     /     V1.1**

## 7. Website, YouTube Live and wedding memories

### G1. Publish the wedding website

An Organiser or Admin chooses a template and edits the theme, couple details, text and photos. Save a draft, preview it as a team member and publish it. Guests see the published version. Their invitation controls which live schedule and RSVP options appear.

A general gallery link opens published albums only. It cannot reveal household details, guest email addresses, a private schedule or another family’s replies.

### G2. Share YouTube Live

The family hosts the broadcast on YouTube and supplies an Unlisted link. Check the link before showing Watch live to invited viewers. Guests can open it without an app account. The team can hide the button after the event. V1 adds no chat or reactions.

Explain that viewers can forward an Unlisted link. Hiding Watch live does not revoke a copied link. The family must change visibility in YouTube to restrict further viewing.

### G3. Keep a separate album for each event

| Action | What happens |
| --- | --- |
| **Choose an album** | Guests can browse published photos by event. Selecting an album for upload shows the event name before submission. |
| **Team upload** | An Organiser or Admin can publish directly after the file passes validation. |
| **Guest upload** | A submitted photo waits for review. The guest sees confirmation that the photo is pending. Other guests cannot see it. |
| **Review** | An Organiser or Admin approves or rejects the photo. Approval publishes it once in its original album. Rejection leaves it unpublished. |

### G4. Thank guests and distribute memories

Publish a thank-you message and let the team choose when to email the gallery link. All invited guests can view published albums, including functions they missed, and download individual photos before the displayed expiry date.

**Acceptance check.**  A guest submits two Mehendi photos. An Admin approves one and rejects the other. The shared collection contains only the approved photo, under Mehendi. Neither photo appears in the Reception album.

*Release 1     /     19 December 2026   Page 7*

---

**MAKE MY MARRIAGE   PRODUCT REQUIREMENTS     /     V1.1**

## 8. Privacy, retention and release boundaries

### What the family can expect

Show the retention dates when the family sets up its gallery. Warn Organisers before access ends so guests have time to download photos. If the wedding date is unknown, wait to calculate deadlines that depend on it.

| Information | V1 starting policy |
| --- | --- |
| **Account and wedding** | An account remains until deletion. Removing a helper ends that person’s access. The shared wedding and expenses remain until the wedding is deleted. |
| **Contacts and invitations** | Remove family contact details and revoke invitation links 90 days after the wedding. A separate gallery link can remain active. |
| **Approved photos** | Keep published photos and thumbnails for six months after the wedding. Show the final access date. Remove stored copies at expiry. |
| **Unpublished files** | Remove abandoned uploads after 24 hours and rejected photos seven days after rejection. Pending and rejected images stay out of shared albums. |
| **Email history** | Keep sending outcomes for 90 days. Remove temporary email content after resolving retries. |
| **Sessions and links** | Deny access when a session or grant expires or is revoked. Replacing a family invitation invalidates the previous link and its open sessions. |

### Privacy and deletion checks

A guest who loses access to an invitation cannot submit a new reply. The separate gallery link still works until its own expiry. Removing a photo stops new downloads. Existing short-lived download links may work until expiry, and downloaded copies remain with the guest.

### Outside the first release

V1 covers one wedding per account and one shared workspace. It excludes custom roles, guest accounts, household member lists, guest categories, fixed budgets, settlements, vendor accounts, bookings and in-app payments.

Email is the only invitation channel. WhatsApp, spreadsheet imports, custom card uploads, bulk photo downloads, chat, accommodation, transport and catering management remain outside V1.

*Release 1     /     19 December 2026   Page 8*

---

**MAKE MY MARRIAGE   PRODUCT REQUIREMENTS     /     V1.1**

## 9. Release checks and success measures

Test two households, two events and an unrelated wedding. Check the guest experience on a phone and the planning dashboard on a larger screen.

| Test | Action | Expected result |
| --- | --- | --- |
| **T1. Setup** | Start without a date, select a template, add a custom event and return later. | The event and checklist remain available. Adding a date activates the countdown. |
| **T2. Access** | Open the planning and wedding day screens as a guest, an Organiser and an Admin. | Only the team can see the plan. Only the Admin can use Wedding Day Mode. No one sees another wedding. |
| **T3. Invitation** | Send a general card to one family and a named card to another. One email fails. | Each preview contains only the selected events. The team can retry the failed address alone. |
| **T4. Reply** | Submit an answer twice, then change it before reminders go out. | The latest response counts once. A fully answered invitation receives no reminder. |
| **T5. Privacy** | Open a family link for the Reception and a general gallery link. | Neither link exposes another family’s RSVP, contact details, private schedule or the expense tracker. |
| **T6. Photos** | Two reviewers act on the same pending photo. | Only the first decision takes effect. The second reviewer sees the saved result. |
| **T7. Resume** | Pause sending after eight of 20 full batches. Reopen the page. | The next batch starts at family 401. Previously accepted sends stay complete. |
| **T8. Expiry** | Test a household link and a gallery link 91 days after the wedding. | The invitation no longer works. The gallery remains available until its six-month expiry. |

### How to judge the first release

Use pilot results to set targets for these three measures.

**Weddings with active plans.**  Share of created weddings with at least one saved event and one completed task.

**RSVP completion.**  Families with all requested replies divided by families with successfully sent invitations. Exclude failed sends and count each household once.

**Photo review time.**  Median time from a guest upload to approval or rejection. Report the number still waiting alongside the median.

*Release 1     /     19 December 2026   Page 9*
