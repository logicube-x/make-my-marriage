import 'server-only';
import { applyWork, mergeDraft, draftWork, savedWork } from '@/modules/onboarding/planning.service';
import { recomputeEventStartsAt } from '@/modules/events/event.repository';
import { isDeepStrictEqual } from 'node:util';
import { localDraftFor, updateLocalDraft } from '@/modules/auth/auth.service';
import { signAvatarUrl } from '@/modules/auth/avatar.service';
import { addFounder, currentMembership } from '@/modules/members/member.service';
import type { Plan } from '@/modules/onboarding/onboarding.model';
import {
  insertWedding,
  readWedding,
  updateWedding,
} from '@/modules/onboarding/onboarding.repository';
import { setupSchema, validWeddingDate } from '@/modules/onboarding/onboarding.schema';
import {
  traditions,
  type Setup,
  type SavedWork,
  type SaveResult,
  type SavedSetup,
} from '@/modules/onboarding/onboarding.types';
import { rotateForMembership, type TeamAccount } from '@/server/auth/session';
import { connectMongoDB } from '@/server/mongodb';

function present(plan: Plan): SavedSetup {
  return {
    creator: plan.creator,
    details: {
      bride: plan.couple?.brideName ?? '',
      groom: plan.couple?.groomName ?? '',
      date: plan.weddingDate ?? '',
      timeZone: plan.timeZone,
      undecided: plan.undecided,
    },
    tradition: traditions.find((item) => item.toUpperCase() === plan.tradition) ?? null,
    ...(plan.selection && {
      selection: { functions: [...plan.selection.functions], checklist: plan.selection.checklist },
    }),
    rev: plan.rev,
  };
}

async function currentPlan(account: TeamAccount): Promise<Plan | null> {
  if (account.localOnly) return localDraftFor(account.user.id);
  return account.membership ? readWedding(account.membership.weddingId) : null;
}

function withWork(saved: SavedSetup, work?: SavedWork): SavedSetup {
  return work && (work.functions.length || work.tasks.length) ? { ...saved, work } : saved;
}

async function dashboard(account: TeamAccount, plan: Plan) {
  const saved = present(plan);
  if (account.localOnly)
    return withWork(
      saved,
      plan.localWork ? draftWork(plan.localWork, saved.details.date) : undefined,
    );
  return withWork(
    saved,
    account.membership ? await savedWork(account.membership.weddingId) : undefined,
  );
}

export async function readSetup(account: TeamAccount) {
  const plan = await currentPlan(account);
  return plan ? dashboard(account, plan) : null;
}

/**
 * Lightweight header-only read used by workspace sub-pages that do not display saved onboarding
 * work, avoiding two extra database round trips on every sidebar navigation.
 */
export async function readWorkspaceMeta(account: TeamAccount) {
  const plan = await currentPlan(account);
  if (!plan) return null;
  const saved = present(plan);
  const names = [saved.details.bride.trim(), saved.details.groom.trim()].filter(Boolean);
  const weddingAvatarKey =
    'avatarKey' in plan && typeof plan.avatarKey === 'string' ? plan.avatarKey : null;
  const weddingAvatarUrl = await signAvatarUrl(weddingAvatarKey);
  return {
    weddingName: names.join(' & ') || 'Your wedding',
    initials: names.map((name) => name[0]).join('&') || '♡',
    weddingAvatarUrl,
    weddingDateLabel:
      saved.details.date && !saved.details.undecided
        ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'UTC' }).format(
            new Date(saved.details.date + 'T00:00:00Z'),
          )
        : 'Date not decided yet',
    details: saved.details,
  };
}

// Add calendar days/months first, then resolve midnight in the wedding's zone.
function deadlinesFor(plan: Plan) {
  if (!plan.weddingDate) return null;
  const day = new Date(plan.weddingDate + 'T00:00:00Z');
  const sixMonths = new Date(day);
  sixMonths.setUTCMonth(day.getUTCMonth() + 7, 0);
  sixMonths.setUTCDate(Math.min(day.getUTCDate(), sixMonths.getUTCDate()));
  day.setUTCDate(day.getUTCDate() + 90);
  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone: plan.timeZone,
    timeZoneName: 'longOffset',
  });
  function midnight(date: Date) {
    const local = date.toISOString().slice(0, 10) + 'T00:00:00';
    function usingOffsetAt(instant: Date) {
      const offset = format.formatToParts(instant).find((part) => part.type === 'timeZoneName');
      return new Date(local + (offset?.value.slice(3) || 'Z'));
    }
    // UTC midnight can fall on the other side of a DST change from local midnight.
    const estimate = usingOffsetAt(date);
    return usingOffsetAt(estimate);
  }
  return { contactsEndAt: midnight(day), galleryEndAt: midnight(sixMonths) };
}

async function persist(
  account: TeamAccount,
  rev: number | null,
  plan: Plan,
  setup: Setup,
  dateChanged: boolean,
  timeZoneChanged: boolean,
) {
  const userId = account.user.id;
  if (account.localOnly) {
    if (!(await updateLocalDraft(userId, rev, plan))) return false;
    return { saved: await dashboard(account, plan) };
  }

  const db = await connectMongoDB();
  const deadlines = deadlinesFor(plan);
  try {
    return await db.transaction(async (session) => {
      const member = await currentMembership(userId, session);
      if (rev === null) {
        if (member || account.membership) return false;
        const weddingId = await insertWedding(plan, deadlines, session);
        await addFounder(userId, weddingId, plan.creator, session);
        await applyWork(weddingId, setup, false, session);
        const rotation = await rotateForMembership(account, session);
        return { saved: withWork(present(plan), await savedWork(weddingId, session)), rotation };
      }
      if (!member || member.weddingId !== account.membership?.weddingId) return false;
      if (!(await updateWedding(member.weddingId, rev, plan, deadlines, session))) return false;
      if (setup.selection || dateChanged)
        await applyWork(member.weddingId, setup, dateChanged, session);
      if (timeZoneChanged) await recomputeEventStartsAt(member.weddingId, plan.timeZone, session);
      return { saved: withWork(present(plan), await savedWork(member.weddingId, session)) };
    });
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 11000) return false;
    throw error;
  }
}

export async function saveSetup(
  account: TeamAccount,
  input: unknown,
  rev: unknown,
): Promise<SaveResult & { rotation?: Awaited<ReturnType<typeof rotateForMembership>> }> {
  const setup = setupSchema(input);
  if (
    !setup ||
    (rev !== null && (typeof rev !== 'number' || !Number.isSafeInteger(rev) || rev < 0))
  ) {
    return { error: 'Check your names, date and template selections, then try again.' };
  }
  const { details, creator, tradition } = setup;
  const existing = await currentPlan(account);
  const previous = existing ? present(existing) : null;
  const selection =
    setup.selection ?? (previous?.tradition === tradition ? previous.selection : undefined);
  const conflict = {
    error: 'Your setup changed elsewhere. Reload the page to see the saved version before editing.',
  };
  if (account.membership && !previous) return conflict;
  const plan: Plan = {
    ...(selection && { selection }),
    ...(account.localOnly &&
      (setup.selection || existing?.localWork) && {
        localWork: mergeDraft(setup, existing?.localWork ?? undefined),
      }),
    creator: previous?.creator ?? creator,
    couple: {
      ...(details.bride && { brideName: details.bride }),
      ...(details.groom && { groomName: details.groom }),
    },
    ...(details.date && { weddingDate: details.date }),
    timeZone: details.timeZone,
    undecided: details.undecided,
    ...(tradition && { tradition: tradition.toUpperCase() }),
    rev: rev === null ? 0 : rev + 1,
  };
  const saved = present(plan);
  if (previous && previous.creator !== creator) return conflict;
  if ((previous?.rev ?? null) !== rev) {
    // A lost response may have followed a successful commit.
    if (existing && isDeepStrictEqual(previous, saved))
      return { saved: await dashboard(account, existing) };
    return conflict;
  }
  if (!validWeddingDate(details, previous?.details))
    return { error: 'Choose a future wedding date or leave it undecided.' };
  const result = await persist(
    account,
    rev,
    plan,
    setup,
    previous?.details.date !== details.date,
    Boolean(previous && previous.details.timeZone !== details.timeZone),
  );
  if (!result) return conflict;
  return result;
}
