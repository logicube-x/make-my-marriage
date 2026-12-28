import type { CampaignSummary, Delivery, MailPurpose } from '@/modules/mail/preview.types';
import { when } from '@/modules/mail/format';
import Link from 'next/link';
import { useState, useRef } from 'react';
import { CampaignPanel } from '@/modules/mail/components/campaign-panel';
import { InvitationReview } from '@/modules/mail/components/invitation-review';
import { eligibility, responseLabel } from '@/modules/households/invitation';
import type { HouseholdItem, HouseholdEventOption } from '@/modules/households/household.types';

const primary =
  'min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary disabled:cursor-not-allowed disabled:opacity-50';
const secondary =
  'min-h-10 cursor-pointer rounded-xl border border-outline-variant px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-40';
const field =
  'min-h-11 min-w-0 rounded-xl border border-outline-variant bg-surface-container-low px-3 text-body-md focus:outline-primary-container';
const check = 'size-4 shrink-0 cursor-pointer accent-primary-container';
const paths = [
  'M16 20v-2a6 6 0 0 0-12 0v2h12ZM10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM16 4a3 3 0 0 1 0 6m1 3q5 1 5 6h-3',
  'M20 10V5H3v14h8M3 6l9 6 8-6M14 17l3 3 5-6',
  'M3 5l18 7-18 7 2-7-2-7ZM5 12h8',
  'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18ZM12 7v6m0 3v.1',
];
type Props = {
  timeZone: string;
  initialDeliveries: Record<string, Delivery>;
  initialCampaigns?: CampaignSummary[];
  initialPurpose?: MailPurpose;
  initialEventId?: string;
  onSent: (id: string) => void;
  items: HouseholdItem[];
  events: HouseholdEventOption[];
  onEdit: (family?: HouseholdItem) => void;
  onLink: (family: HouseholdItem) => void;
  busy: boolean;
};
const pageSize = 10;

const PURPOSE_META: Record<
  MailPurpose,
  { tab: string; heading: string; subtitle: string; emptyNote: string }
> = {
  INVITATION: {
    tab: 'Invitation',
    heading: 'Create invitation',
    subtitle: 'Step 1 — Select families to invite',
    emptyNote: '',
  },
  REMINDER: {
    tab: 'Reminder',
    heading: 'Send RSVP reminder',
    subtitle: 'Only unanswered functions from a sent invitation are included.',
    emptyNote: 'Families who already answered every function or were never emailed are excluded.',
  },
  UPDATE: {
    tab: 'Schedule update',
    heading: 'Send schedule update',
    subtitle: 'Select the updated function(s) and confirm affected families. RSVPs stay saved.',
    emptyNote:
      'Choose at least one affected wedding function. Live-day updates require Admin access.',
  },
  THANKS: {
    tab: 'Thank-you',
    heading: 'Thank-you & gallery',
    subtitle: 'Send thank-you notes and the private photo gallery link from Photo Gallery.',
    emptyNote: 'Manage thank-you messages and gallery campaigns inside Photo Gallery.',
  },
};

export function InvitationsView({
  timeZone,
  initialDeliveries,
  initialCampaigns = [],
  initialPurpose,
  initialEventId,
  onSent,
  items,
  events,
  onEdit,
  onLink,
  busy,
}: Props) {
  const validInitialEvent =
    initialEventId && events.some((ev) => ev.id === initialEventId) ? initialEventId : '';
  const [deliveries, setDeliveries] = useState(initialDeliveries);
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>(initialCampaigns);
  const status = (item: HouseholdItem) => deliveries[item.id]?.status ?? 'Not sent';
  const [purpose, setPurpose] = useState<MailPurpose>(initialPurpose ?? 'INVITATION');
  const [creating, setCreating] = useState(
    Boolean(initialPurpose === 'REMINDER' || initialPurpose === 'UPDATE'),
  );
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [event, setEvent] = useState(initialPurpose === 'UPDATE' ? '' : validInitialEvent);
  const [updateEventIds, setUpdateEventIds] = useState<string[]>(
    validInitialEvent ? [validInitialEvent] : [],
  );
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>(() => {
    if (!validInitialEvent || initialPurpose !== 'UPDATE') return [];
    return items
      .filter(
        (item) =>
          !eligibility(item) && item.replies.some((reply) => reply.eventId === validInitialEvent),
      )
      .map((item) => item.id);
  });
  const [preview, setPreview] = useState<{
    ids: string[];
    purpose: MailPurpose;
    eventIds?: string[];
  } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  function composeIssue(item: HouseholdItem, targetPurpose: MailPurpose): string | null {
    const base = eligibility(item);
    if (base) return base;
    if (targetPurpose === 'REMINDER') {
      if (status(item) !== 'Sent') return 'Invitation not sent yet';
      const relevant = event ? item.replies.filter((r) => r.eventId === event) : item.replies;
      if (!relevant.length) return 'No functions';
      if (!relevant.some((r) => r.answer === 'PENDING')) return 'Already responded';
    }
    if (targetPurpose === 'UPDATE' && updateEventIds.length > 0) {
      if (!item.replies.some((r) => updateEventIds.includes(r.eventId))) {
        return 'Not invited to selected function';
      }
    }
    return null;
  }

  const chosen = items.filter((item) => selected.includes(item.id));
  const eligible = chosen.filter((item) => !composeIssue(item, creating ? purpose : 'INVITATION'));
  const shown = items.filter((item) => {
    const query = search.trim().toLowerCase();
    if (
      !item.contactName.toLowerCase().includes(query) &&
      !item.email?.toLowerCase().includes(query)
    )
      return false;
    if (creating && purpose === 'UPDATE') {
      if (
        updateEventIds.length > 0 &&
        !item.replies.some((reply) => updateEventIds.includes(reply.eventId))
      )
        return false;
    } else if (event && !item.replies.some((reply) => reply.eventId === event)) {
      return false;
    }
    if (creating) return !filter || item.cardStyle === filter;
    return !filter || filter === status(item) || filter === eligibility(item);
  });
  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const current = Math.min(page, pages);
  const rows = shown.slice((current - 1) * pageSize, current * pageSize);
  const group = creating ? shown.filter((item) => !composeIssue(item, purpose)) : rows;
  const all = group.length > 0 && group.every((item) => selected.includes(item.id));
  const needsUpdateEvent = creating && purpose === 'UPDATE' && updateEventIds.length === 0;

  if (preview?.ids.length)
    return (
      <InvitationReview
        purpose={preview.purpose}
        {...(preview.eventIds?.length && { eventIds: preview.eventIds })}
        ids={preview.ids}
        previous={deliveries[preview.ids[0]!]}
        onCampaign={(summary) => {
          setCampaigns((old) =>
            old.some((c) => c.campaignId === summary.campaignId)
              ? old.map((c) => (c.campaignId === summary.campaignId ? summary : c))
              : [summary, ...old],
          );
        }}
        onResult={(id, result) => {
          if (preview.purpose !== 'INVITATION') return;
          setDeliveries((old) => ({ ...old, [id]: { ...old[id], ...result } }));
          if (result.status === 'Sent') onSent(id);
        }}
        onBack={() => {
          setPreview(null);
          requestAnimationFrame(() => heading.current?.focus());
        }}
      />
    );
  function review(list: HouseholdItem[], targetPurpose: MailPurpose = purpose) {
    if (!list.length) return;
    const eventIds =
      targetPurpose === 'UPDATE'
        ? updateEventIds
        : targetPurpose === 'REMINDER' && event
          ? [event]
          : undefined;
    if (targetPurpose === 'UPDATE' && !eventIds?.length) return;
    setPreview({
      ids: list.map((item) => item.id),
      purpose: targetPurpose,
      ...(eventIds?.length && { eventIds }),
    });
  }
  function reset() {
    setSearch('');
    setFilter('');
    setEvent('');
    setPage(1);
  }
  function changeMode(next: boolean, nextPurpose?: MailPurpose) {
    reset();
    if (nextPurpose) setPurpose(nextPurpose);
    setCreating(next);
    if (!next) {
      setSelected([]);
      setPurpose('INVITATION');
    } else if (nextPurpose === 'REMINDER') {
      setSelected([]);
    }
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }
  function toggleUpdateEvent(eventId: string, enabled: boolean) {
    setUpdateEventIds((old) =>
      enabled ? [...new Set([...old, eventId])] : old.filter((id) => id !== eventId),
    );
    setPage(1);
  }
  function toggle(list: HouseholdItem[], enabled: boolean) {
    const ids = list.map((item) => item.id);
    setSelected((previous) =>
      enabled ? [...new Set([...previous, ...ids])] : previous.filter((id) => !ids.includes(id)),
    );
  }
  if (!items.length)
    return (
      <section className="mx-auto mt-[10vh] flex max-w-[600px] flex-col items-center gap-4 rounded-2xl border border-outline-variant bg-white p-6 text-center shadow-sm sm:p-12">
        <div className="h-28 w-36">
          <svg
            aria-hidden="true"
            className="w-full h-full"
            fill="none"
            viewBox="0 0 160 120"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M36 86C24 76 18 60 22 44"
              stroke="#376854"
              strokeLinecap="round"
              strokeWidth="1.4"
            ></path>
            <path
              d="M22 64C15 60 13 53 16 48C21 51 24 57 22 64Z"
              fill="#b9eed6"
              stroke="#376854"
              strokeLinejoin="round"
              strokeWidth="1.2"
            ></path>
            <path
              d="M27 75C20 74 15 69 16 63C22 64 26 69 27 75Z"
              fill="#b9eed6"
              stroke="#376854"
              strokeLinejoin="round"
              strokeWidth="1.2"
            ></path>

            <path
              d="M124 86C136 76 142 60 138 44"
              stroke="#376854"
              strokeLinecap="round"
              strokeWidth="1.4"
            ></path>
            <path
              d="M138 64C145 60 147 53 144 48C139 51 136 57 138 64Z"
              fill="#b9eed6"
              stroke="#376854"
              strokeLinejoin="round"
              strokeWidth="1.2"
            ></path>
            <path
              d="M133 75C140 74 145 69 144 63C138 64 134 69 133 75Z"
              fill="#b9eed6"
              stroke="#376854"
              strokeLinejoin="round"
              strokeWidth="1.2"
            ></path>

            <rect
              fill="#faf9f5"
              height="58"
              rx="6"
              stroke="#173f35"
              strokeWidth="1.6"
              width="84"
              x="38"
              y="34"
            ></rect>
            <path
              d="M40 38L80 66L120 38"
              stroke="#173f35"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.6"
            ></path>
            <path d="M40 88L66 64" stroke="#c0c8c4" strokeLinecap="round" strokeWidth="1.2"></path>
            <path d="M120 88L94 64" stroke="#c0c8c4" strokeLinecap="round" strokeWidth="1.2"></path>

            <circle cx="80" cy="65" fill="#173f35" r="8"></circle>
            <path
              d="M80 61V69M77 64C78.5 63 81.5 63 83 64"
              stroke="#c1ecdd"
              strokeLinecap="round"
              strokeWidth="1.2"
            ></path>
          </svg>
        </div>
        <h2 className="font-display text-headline-lg">Your guest list starts here.</h2>
        <p className="max-w-sm text-body-lg text-on-surface-variant">
          Add your guest families to start creating and sending personalised wedding invitations.
        </p>
        <button className={primary} onClick={() => onEdit()}>
          + Add guest family
        </button>
        <Link href="/guests" className="text-label-lg text-primary underline underline-offset-4">
          Go to Guest Management
        </Link>
      </section>
    );
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 ref={heading} tabIndex={-1} className="font-display text-headline-lg outline-none">
            {creating ? PURPOSE_META[purpose].heading : 'Invitations'}
          </h2>
          <p className="mt-1 text-body-lg text-on-surface-variant">
            {creating
              ? PURPOSE_META[purpose].subtitle
              : 'Invite your loved ones and track their responses.'}
          </p>
        </div>
        {creating ? (
          <button className={secondary} onClick={() => changeMode(false)}>
            ← Invitations
          </button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button className={secondary} onClick={() => changeMode(true, 'REMINDER')}>
              Send reminder
            </button>
            <button className={secondary} onClick={() => changeMode(true, 'UPDATE')}>
              Schedule update
            </button>
            <button className={primary} onClick={() => changeMode(true, 'INVITATION')}>
              + Create invitation
            </button>
          </div>
        )}
      </div>
      {creating && (
        <section aria-label="Email campaign type" className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['INVITATION', 'REMINDER', 'UPDATE'] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={purpose === option}
                onClick={() => {
                  setPurpose(option);
                  setSelected([]);
                  setPage(1);
                }}
                className={`min-h-10 cursor-pointer rounded-full px-4 text-label-md ${
                  purpose === option
                    ? 'bg-primary-container text-white'
                    : 'border border-outline-variant bg-white text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                {PURPOSE_META[option].tab}
              </button>
            ))}
          </div>
          {PURPOSE_META[purpose].emptyNote && (
            <p className="rounded-xl border border-outline-variant bg-white px-4 py-3 text-body-sm text-on-surface-variant">
              {PURPOSE_META[purpose].emptyNote}
            </p>
          )}
          {purpose === 'UPDATE' && (
            <div className="rounded-2xl border border-outline-variant bg-white p-4">
              <p className="text-label-lg text-primary">Select updated wedding function(s)</p>
              <p className="mt-0.5 text-body-sm text-on-surface-variant">
                Current saved times and venues shown below will be included in the email.
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {events.map((option) => {
                  const active = updateEventIds.includes(option.id);
                  return (
                    <label
                      key={option.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 ${
                        active
                          ? 'border-primary-container bg-primary-fixed/20'
                          : 'border-outline-variant bg-surface/50 hover:bg-surface-container-low'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className={check + ' mt-0.5'}
                        checked={active}
                        onChange={(e) => toggleUpdateEvent(option.id, e.target.checked)}
                      />
                      <span className="min-w-0">
                        <span className="block text-label-lg text-primary">{option.name}</span>
                        <span className="block text-body-sm text-on-surface-variant">
                          {when(option)}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}
      {!creating && (
        <section
          aria-label="Invitation summary"
          className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:gap-6"
        >
          {['Total families', 'Invitations sent', 'Not sent', 'Failed'].map((label, index) => (
            <div
              key={label}
              className="flex flex-col justify-between gap-3 rounded-xl border border-outline-variant bg-white p-4 xl:p-6"
            >
              <div className="flex justify-between gap-1 text-label-md text-on-surface-variant">
                {label}
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="size-5 shrink-0 fill-none stroke-current text-primary"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={paths[index]} />
                </svg>
              </div>
              <span className="font-display text-headline-md">
                {index === 0
                  ? items.length
                  : items.filter((item) => status(item) === (index === 1 ? 'Sent' : label)).length}
              </span>
            </div>
          ))}
        </section>
      )}
      <section className="rounded-2xl border border-outline-variant bg-white">
        <div className="flex flex-wrap gap-3 p-4">
          <input
            type="search"
            aria-label="Search by family name or email"
            placeholder="Search by family name or email"
            className={field + ' flex-[2_1_240px]'}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <select
            aria-label={creating ? 'Filter by wording' : 'Filter by invitation status'}
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setPage(1);
            }}
            className={field + ' flex-[1_1_175px]'}
          >
            {creating ? (
              <>
                <option value="">All wording</option>
                <option value="GENERAL">General</option>
                <option value="NAMED">Personalised</option>
              </>
            ) : (
              <>
                <option value="">All invitation statuses</option>
                {[
                  'Sent',
                  'Not sent',
                  'Failed',
                  'Sending',
                  'Pending',
                  'Needs review',
                  'Skipped',
                  'Missing email',
                  'Invalid email',
                ].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </>
            )}
          </select>
          {!(creating && purpose === 'UPDATE') && (
            <select
              aria-label="Filter by wedding function"
              className={field + ' flex-[1_1_180px]'}
              value={event}
              onChange={(e) => {
                setEvent(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All wedding functions</option>
              {events.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 border-y border-outline-variant bg-primary-fixed/25 px-4 py-3 text-label-md text-primary">
          <label className="flex items-center gap-2">
            <input
              className={check}
              type="checkbox"
              checked={all}
              disabled={!group.length}
              ref={(el) => {
                if (el) el.indeterminate = !all && group.some((item) => selected.includes(item.id));
              }}
              onChange={(e) => toggle(group, e.target.checked)}
            />
            {creating ? 'Select all eligible families' : 'Select page'}
          </label>
          <span role="status">
            {chosen.length} selected
            {chosen.length > 0 &&
              ' · ' +
                eligible.length +
                ' eligible · ' +
                (chosen.length - eligible.length) +
                ' excluded'}
          </span>
          {chosen.length > 0 && (
            <button className="cursor-pointer underline" onClick={() => setSelected([])}>
              Clear
            </button>
          )}
          {!creating && chosen.length > 0 && (
            <button className={secondary + ' ml-auto'} onClick={() => changeMode(true)}>
              Review selected
            </button>
          )}
        </div>
        {!rows.length ? (
          <div className="p-8 text-center">
            No matching families.{' '}
            <button className="cursor-pointer underline" onClick={reset}>
              Clear filters
            </button>
          </div>
        ) : (
          <table className="block w-full text-left text-body-sm xl:table xl:table-fixed">
            <thead className="hidden bg-surface-container-low text-label-md text-on-surface-variant xl:table-header-group">
              <tr>
                {[
                  'Family name',
                  'Email address',
                  'Invited functions',
                  creating ? 'Invitation type' : 'Invitation status',
                  creating ? 'Email eligibility' : 'RSVP status',
                  ...(creating ? [] : ['Last sent']),
                  'Actions',
                ].map((label) => (
                  <th
                    key={label}
                    className={`px-3 py-4 font-semibold ${
                      label === 'Email address'
                        ? 'xl:w-[28%]'
                        : label === 'Actions'
                          ? 'xl:w-20'
                          : ''
                    }`}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="block divide-y divide-outline-variant/60 xl:table-row-group">
              {rows.map((item) => {
                const baseIssue = eligibility(item);
                const issue = composeIssue(item, creating ? purpose : 'INVITATION');
                const response = responseLabel(item, event);
                const checked = selected.includes(item.id);
                return (
                  <tr
                    key={item.id}
                    className="grid grid-cols-[1fr_auto] items-center gap-y-2 p-4 has-checked:bg-primary-fixed/20 xl:table-row [&>td]:min-w-0 xl:[&>td]:px-3 xl:[&>td]:py-5"
                  >
                    <td>
                      <label className="flex items-center gap-2 text-label-lg">
                        <input
                          type="checkbox"
                          className={check}
                          checked={checked}
                          onChange={(e) => toggle([item], e.target.checked)}
                        />
                        <span className="min-w-0 [overflow-wrap:anywhere]">{item.contactName}</span>
                      </label>
                    </td>
                    <td className="col-span-2 [overflow-wrap:anywhere]">
                      {item.email ? (
                        item.email.includes('@') ? (
                          <>
                            {item.email.slice(0, item.email.indexOf('@'))}
                            <wbr />
                            {item.email.slice(item.email.indexOf('@'))}
                          </>
                        ) : (
                          item.email
                        )
                      ) : (
                        'Missing email'
                      )}
                      {baseIssue && (
                        <button
                          className="block cursor-pointer text-primary underline"
                          onClick={() => onEdit(item)}
                        >
                          {baseIssue === 'No functions' ? 'Edit functions' : 'Edit email'}
                        </button>
                      )}
                    </td>
                    <td className="col-span-2">
                      <div className="flex flex-wrap gap-1">
                        {item.replies.map((reply) => (
                          <span
                            key={reply.eventId}
                            className="max-w-full rounded-lg bg-primary-fixed/40 px-2 py-1 text-label-sm text-primary [overflow-wrap:anywhere]"
                          >
                            {reply.eventName}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="col-span-2">
                      <span
                        className={
                          'inline-block rounded-full px-2 py-1 text-label-sm ' +
                          (!creating && issue
                            ? 'bg-tertiary-fixed/60'
                            : 'bg-surface-container-high')
                        }
                      >
                        {creating
                          ? item.cardStyle === 'NAMED'
                            ? 'Personalised'
                            : 'General'
                          : deliveries[item.id]?.status || issue || 'Not sent'}
                      </span>
                    </td>
                    <td className="col-span-2">
                      <span
                        className={
                          'inline-block rounded-full px-2 py-1 text-label-sm ' +
                          ((creating ? !issue : response === 'Attending')
                            ? 'bg-secondary-container text-primary'
                            : 'bg-tertiary-fixed/50')
                        }
                      >
                        {creating ? issue || 'Eligible' : response}
                      </span>
                    </td>
                    {!creating && (
                      <td className="col-span-2 text-on-surface-variant">
                        <span className="xl:hidden">Last sent </span>
                        {deliveries[item.id]?.sentAt
                          ? new Intl.DateTimeFormat('en-IN', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                              timeZone,
                            }).format(new Date(deliveries[item.id]!.sentAt!)) +
                            ' ' +
                            timeZone
                          : '—'}
                      </td>
                    )}
                    <td className="col-start-2 row-start-1">
                      <button
                        aria-label={'Actions for ' + item.contactName}
                        popoverTarget={'actions-' + item.id}
                        className="size-10 cursor-pointer rounded-lg text-lg hover:bg-surface-container-low"
                      >
                        ⋮
                      </button>
                      <div
                        popover="auto"
                        id={'actions-' + item.id}
                        className="fixed inset-0 m-auto h-fit w-64 rounded-xl border border-outline-variant bg-white p-3 text-label-lg shadow-dashboard backdrop:bg-primary/20 [&_button]:block [&_button]:w-full [&_button]:cursor-pointer [&_button]:rounded-lg [&_button]:p-3 [&_button]:text-left [&_button:hover]:bg-surface-container-low"
                        onClick={(e) => {
                          if (e.target instanceof HTMLButtonElement) e.currentTarget.hidePopover();
                        }}
                      >
                        <p className="truncate px-3 py-2 text-on-surface-variant">
                          {item.contactName}
                        </p>
                        <button onClick={() => review([item], 'INVITATION')}>
                          Preview invitation
                        </button>
                        {status(item) === 'Sent' &&
                          item.replies.some((reply) => reply.answer === 'PENDING') && (
                            <button onClick={() => review([item], 'REMINDER')}>
                              Preview reminder
                            </button>
                          )}
                        {!item.replies.length && (
                          <p className="px-3 text-body-sm text-on-surface-variant">
                            Edit this family and select a function to share a link.
                          </p>
                        )}
                        <button
                          disabled={busy || !item.replies.length}
                          className="disabled:cursor-not-allowed disabled:opacity-50"
                          onClick={() => {
                            if (
                              !item.hasActiveLink ||
                              window.confirm(
                                'Replace the current link? The old link will stop working. Saved replies will stay.',
                              )
                            )
                              onLink(item);
                          }}
                        >
                          {item.hasActiveLink ? 'Replace private link' : 'Create private link'}
                        </button>
                        <button onClick={() => onEdit(item)}>Edit family</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant p-4 text-body-sm">
          <span>
            {shown.length} families · Page {current} of {pages}
          </span>
          <div className="flex gap-2">
            <button
              className={secondary}
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
            >
              Previous
            </button>
            <button
              className={secondary}
              disabled={current === pages}
              onClick={() => setPage(current + 1)}
            >
              Next
            </button>
          </div>
        </footer>
      </section>
      {creating && (
        <div className="sticky bottom-0 flex flex-wrap justify-end gap-3 border-t border-outline-variant bg-surface py-3">
          <button className={secondary} onClick={() => changeMode(false)}>
            Cancel
          </button>
          <button
            className={primary}
            disabled={!eligible.length || needsUpdateEvent}
            onClick={() => review(chosen, purpose)}
          >
            Continue to preview →
          </button>
        </div>
      )}
      <CampaignPanel campaigns={campaigns} onCampaignsChange={setCampaigns} />
      <p className="text-body-sm text-on-surface-variant">
        Select one or more families to send in resumable batches of up to 50 individual emails. Sent
        means the email provider accepted the invitation. Inbox delivery is unconfirmed. Sharing a
        link doesn’t mark an email as sent.
      </p>
    </div>
  );
}
