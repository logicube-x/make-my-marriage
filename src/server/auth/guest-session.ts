import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import mongoose, {
  Schema,
  model,
  type ClientSession,
  type InferSchemaType,
  type Model,
} from 'mongoose';
import { AccessGrant } from '@/modules/access/access-grant.model';
import { Household } from '@/modules/households/household.model';
import { readWedding } from '@/modules/onboarding/onboarding.repository';
import { connectMongoDB } from '@/server/mongodb';
import { digest, token } from '@/server/security/credentials';

const guestSessionSchema = new Schema(
  {
    grantId: { type: Schema.Types.ObjectId, required: true },
    userId: Schema.Types.ObjectId,
    tokenDigest: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: 'sessions', timestamps: true },
);

type GuestSessionRecord = InferSchemaType<typeof guestSessionSchema>;
const GuestSession: Model<GuestSessionRecord> =
  (mongoose.models.GuestSession as Model<GuestSessionRecord> | undefined) ??
  model<GuestSessionRecord>('GuestSession', guestSessionSchema);

export const guestSessionName = '__Host-mmm-guest';
export const guestCookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/',
} as const;
export const guestSessionSeconds = 7 * 24 * 60 * 60;
const validToken = /^[A-Za-z0-9_-]{43}$/;

export type GuestKind = 'FAMILY' | 'STREAM';

export type GuestContext = {
  kind: GuestKind;
  grantId: string;
  weddingId: string;
  householdId: string;
  inviteVersion: number;
  timeZone: string;
  couple: { brideName?: string; groomName?: string };
  weddingDate?: string;
};

export async function startGuestSession(grantId: string, maxExpiresAt: Date, previous?: string) {
  await connectMongoDB();
  if (previous && validToken.test(previous)) await revokeGuestSession(previous);
  const raw = token();
  const capped = Math.min(Date.now() + guestSessionSeconds * 1000, maxExpiresAt.getTime());
  const expiresAt = new Date(capped);
  await GuestSession.create({
    grantId,
    tokenDigest: digest(raw),
    expiresAt,
  });
  return { value: raw, expiresAt };
}

export async function revokeGuestSession(raw: string) {
  if (!validToken.test(raw)) return;
  await connectMongoDB();
  await GuestSession.deleteOne({
    tokenDigest: digest(raw),
    grantId: { $exists: true },
    userId: null,
  });
}

export async function revokeGuestSessionsForGrants(grantIds: string[], session: ClientSession) {
  if (!grantIds.length) return;
  await GuestSession.deleteMany({ grantId: { $in: grantIds }, userId: null }, { session });
}

export async function resolveGuestSession(raw?: string): Promise<GuestContext | null> {
  if (!raw || !validToken.test(raw)) return null;
  await connectMongoDB();
  const now = new Date();
  const session = await GuestSession.findOne({
    tokenDigest: digest(raw),
    userId: null,
    grantId: { $exists: true },
    expiresAt: { $gt: now },
  }).lean();
  if (!session) return null;

  const grant = await AccessGrant.findOne({
    _id: session.grantId,
    kind: { $in: ['FAMILY', 'STREAM'] },
    revokedAt: null,
    expiresAt: { $gt: now },
  }).lean();
  if (!grant) return null;

  const wedding = await readWedding(grant.weddingId.toString());
  if (!wedding) return null;

  const couple = {
    ...(wedding.couple?.brideName && { brideName: wedding.couple.brideName }),
    ...(wedding.couple?.groomName && { groomName: wedding.couple.groomName }),
  };

  if (grant.kind === 'STREAM') {
    return {
      kind: 'STREAM',
      grantId: grant._id.toString(),
      weddingId: grant.weddingId.toString(),
      householdId: '',
      inviteVersion: 0,
      timeZone: wedding.timeZone,
      couple,
      ...(wedding.weddingDate && { weddingDate: wedding.weddingDate }),
    };
  }

  if (!grant.householdId || grant.inviteVersion == null) return null;
  if (wedding.contactsEndAt && wedding.contactsEndAt.getTime() <= now.getTime()) return null;

  const household = await Household.findOne({
    _id: grant.householdId,
    weddingId: grant.weddingId,
    inviteVersion: grant.inviteVersion,
  })
    .select('inviteVersion')
    .lean();
  if (!household) return null;

  return {
    kind: 'FAMILY',
    grantId: grant._id.toString(),
    weddingId: grant.weddingId.toString(),
    householdId: grant.householdId.toString(),
    inviteVersion: grant.inviteVersion,
    timeZone: wedding.timeZone,
    couple,
    ...(wedding.weddingDate && { weddingDate: wedding.weddingDate }),
  };
}

export function guestCsrfToken(raw: string) {
  return digest('guest-csrf:' + raw);
}

export function matchesGuestCsrf(raw: string, submitted: string | null) {
  return (
    !!submitted &&
    /^[a-f0-9]{64}$/.test(submitted) &&
    timingSafeEqual(Buffer.from(submitted), Buffer.from(guestCsrfToken(raw)))
  );
}
