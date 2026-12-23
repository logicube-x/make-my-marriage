import 'server-only';
import { isDeepStrictEqual } from 'node:util';
import { localDraftFor, updateLocalDraft } from '@/modules/auth/auth.service';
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
    rev: plan.rev,
  };
}

export async function readSetup(account: TeamAccount) {
  const plan = account.localOnly
    ? await localDraftFor(account.user.id)
    : account.membership && (await readWedding(account.membership.weddingId));
  return plan ? present(plan) : null;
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

async function persist(account: TeamAccount, rev: number | null, plan: Plan) {
  const userId = account.user.id;
  if (account.localOnly) return updateLocalDraft(userId, rev, plan);

  const db = await connectMongoDB();
  const deadlines = deadlinesFor(plan);
  try {
    return await db.transaction(async (session) => {
      const member = await currentMembership(userId, session);
      if (rev === null) {
        if (member || account.membership) return false;
        const weddingId = await insertWedding(plan, deadlines, session);
        await addFounder(userId, weddingId, plan.creator, session);
        return rotateForMembership(account, session);
      }
      if (!member || member.weddingId !== account.membership?.weddingId) return false;
      return updateWedding(member.weddingId, rev, plan, deadlines, session);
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
    return { error: 'Check your names, date and tradition, then try again.' };
  }
  const { details, creator, tradition } = setup;
  const previous = await readSetup(account);
  const conflict = {
    error: 'Your setup changed elsewhere. Reload the page to see the saved version before editing.',
  };
  if (account.membership && !previous) return conflict;
  const plan: Plan = {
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
    if (previous && isDeepStrictEqual(previous, saved)) return { saved: previous };
    return conflict;
  }
  if (!validWeddingDate(details, previous?.details))
    return { error: 'Choose a future wedding date or leave it undecided.' };
  const result = await persist(account, rev, plan);
  if (!result) return conflict;
  return result === true ? { saved } : { saved, rotation: result };
}
