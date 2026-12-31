import 'server-only';
import { approvedInvitationPhoto, type PhotoActor } from '@/modules/gallery/photo.service';
import { validHouseholdId } from '@/modules/households/household.schema';
import { getGuestInvitation, listHouseholds } from '@/modules/households/household.service';
import { composeCard } from '@/modules/invitation-design/design.card';
import { readDesign, writeDesign } from '@/modules/invitation-design/design.repository';
import { defaultDesign, parseDesign, type Design } from '@/modules/invitation-design/design.schema';
import type { GuestContext } from '@/server/auth/guest-session';
import type { TeamAccount } from '@/server/auth/session';

function failure(code: string) {
  return { ok: false, code } as const;
}

async function photoUrl(actor: PhotoActor, design: Design) {
  if (!design.photoId) return null;
  try {
    return await approvedInvitationPhoto(actor, design.photoId);
  } catch {
    // A temporary storage outage must not prevent guests from seeing invitation text.
    return null;
  }
}

export async function loadDesigner(account: TeamAccount) {
  if (!account.membership || account.localOnly) return failure('WEDDING_REQUIRED');
  const wedding = await readDesign(account.membership.weddingId);
  if (!wedding) return failure('NOT_FOUND');
  const saved = wedding.invitationDesign;
  const draft = saved ? parseDesign(saved.draft) : defaultDesign();
  if (!draft) return failure('INVALID_DRAFT');
  return {
    ok: true,
    data: {
      draft,
      rev: saved?.rev ?? 0,
      publishedAt: saved?.publishedAt?.toISOString() ?? null,
      photoUrl: await photoUrl({ scope: 'TEAM', account }, draft),
    },
  } as const;
}

export async function saveDesign(
  account: TeamAccount,
  revision: unknown,
  input: unknown,
  mode: unknown,
) {
  if (!account.membership || account.localOnly) return failure('WEDDING_REQUIRED');
  const draft = parseDesign(input);
  if (
    !draft ||
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    revision >= Number.MAX_SAFE_INTEGER ||
    (mode !== 'SAVE' && mode !== 'PUBLISH')
  )
    return failure('INVALID_INPUT');
  if (draft.photoId && !(await photoUrl({ scope: 'TEAM', account }, draft)))
    return failure('PHOTO_UNAVAILABLE');
  const saved = await writeDesign(
    account.membership.weddingId,
    revision,
    draft,
    mode === 'PUBLISH',
  );
  if (!saved) return failure('REVISION_CONFLICT');
  return { ok: true, data: { rev: revision + 1, draft, published: mode === 'PUBLISH' } } as const;
}

export async function previewDesign(account: TeamAccount, householdId: unknown, input: unknown) {
  if (!account.membership || account.localOnly) return failure('WEDDING_REQUIRED');
  const design = parseDesign(input);
  if (!design || !validHouseholdId(householdId)) return failure('INVALID_INPUT');
  const [wedding, families] = await Promise.all([
    readDesign(account.membership.weddingId),
    listHouseholds(account),
  ]);
  if (!wedding || !families.ok) return failure('NOT_FOUND');
  const family = families.data.items.find((item) => item.id === householdId);
  if (!family) return failure('NOT_FOUND');
  const invited = new Set(family.replies.map((reply) => reply.eventId));
  const events = families.data.events.filter((event) => invited.has(event.id));
  if (!events.length) return failure('NO_FUNCTIONS');
  const card = composeCard(design, {
    couple: [wedding.couple?.brideName, wedding.couple?.groomName].filter(Boolean).join(' & '),
    date: wedding.undecided ? undefined : (wedding.weddingDate ?? undefined),
    style: family.cardStyle,
    name: family.contactName,
    events,
  });
  return {
    ok: true,
    data: { card, photoUrl: await photoUrl({ scope: 'TEAM', account }, design) },
  } as const;
}

// Accept only the trusted family context obtained after active guest session resolution.
export async function publishedCard(guest: GuestContext) {
  if (guest.kind !== 'FAMILY') return null;
  const wedding = await readDesign(guest.weddingId, true);
  const design = parseDesign(wedding?.invitationDesign?.published);
  if (!design) return null;
  const result = await getGuestInvitation(guest);
  if (!result.ok || !result.data.events.length) return null;
  const data = result.data;
  const card = composeCard(design, {
    couple: [data.couple.brideName, data.couple.groomName].filter(Boolean).join(' & '),
    date: data.weddingDate,
    style: data.cardStyle,
    name: data.contactName,
    events: data.events.map((e) => ({
      id: e.eventId,
      name: e.name,
      ...(e.localDate && { localDate: e.localDate }),
      ...(e.localTime && { localTime: e.localTime }),
      ...(e.venue?.name && { venueName: e.venue.name }),
    })),
  });
  return {
    card,
    photoUrl: await photoUrl(
      {
        scope: 'GUEST',
        grant: { kind: 'FAMILY', grantId: guest.grantId, weddingId: guest.weddingId },
      },
      design,
    ),
  };
}
