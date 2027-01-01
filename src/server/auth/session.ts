import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import { cache } from 'react';
import { cookies } from 'next/headers';
import mongoose, {
  Schema,
  model,
  type ClientSession,
  type Model,
  type InferSchemaType,
} from 'mongoose';
import { currentMembership } from '@/modules/members/member.service';
import { advanceSessionVersion, sessionIdentity } from '@/modules/auth/auth.service';
import { connectMongoDB } from '@/server/mongodb';
import { digest, token } from '@/server/security/credentials';

const sessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    grantId: Schema.Types.ObjectId,
    sessionVersion: { type: Number, required: true },
    localOnly: Boolean,
    tokenDigest: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: 'sessions', timestamps: true },
);
type SessionRecord = InferSchemaType<typeof sessionSchema>;
const TeamSession: Model<SessionRecord> =
  (mongoose.models.TeamSession as Model<SessionRecord> | undefined) ??
  model<SessionRecord>('TeamSession', sessionSchema);

export const sessionName = '__Host-mmm-team';
export const challengeName = '__Host-mmm-verify';
export const cookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } as const;
export const sessionSeconds = 7 * 24 * 60 * 60;

const validToken = /^[A-Za-z0-9_-]{43}$/;

export async function revoke(raw: string) {
  await connectMongoDB();
  await TeamSession.deleteOne({
    tokenDigest: digest(raw),
    userId: { $exists: true },
    grantId: null,
  });
}

export async function revokeAllUserSessions(userId: string, session: ClientSession) {
  await TeamSession.deleteMany({ userId, grantId: null }, { session });
}

export async function startSession(
  identity: { userId: string; sessionVersion: number; localOnly: boolean },
  previous?: string,
) {
  await connectMongoDB();
  if (previous && validToken.test(previous)) await revoke(previous);
  const raw = token();
  await TeamSession.create({
    userId: identity.userId,
    sessionVersion: identity.sessionVersion,
    localOnly: identity.localOnly,
    tokenDigest: digest(raw),
    expiresAt: new Date(Date.now() + sessionSeconds * 1000),
  });
  return raw;
}

export async function resolveSession(raw?: string) {
  if (!raw || !validToken.test(raw)) return null;
  await connectMongoDB();
  const session = await TeamSession.findOne({
    tokenDigest: digest(raw),
    grantId: null,
    userId: { $exists: true },
    expiresAt: { $gt: new Date() },
  }).lean();
  if (!session) return null;
  const userId = session.userId.toString();
  const localOnly = session.localOnly === true;
  const [user, membership] = await Promise.all([
    sessionIdentity(userId, session.sessionVersion, localOnly),
    localOnly ? Promise.resolve(null) : currentMembership(userId),
  ]);
  if (!user) return null;
  return {
    user,
    membership,
    localOnly,
    sessionVersion: session.sessionVersion,
    tokenDigest: session.tokenDigest,
  };
}

export type TeamAccount = NonNullable<Awaited<ReturnType<typeof resolveSession>>>;

// Only the initiating browser receives the new privilege. Older sessions must sign in again.
export async function rotateForMembership(account: TeamAccount, session: ClientSession) {
  const { user, sessionVersion, tokenDigest } = account;
  const value = token();
  const rotated = await TeamSession.findOneAndUpdate(
    {
      userId: user.id,
      tokenDigest,
      sessionVersion,
      grantId: null,
      localOnly: { $ne: true },
      expiresAt: { $gt: new Date() },
    },
    { $set: { tokenDigest: digest(value) }, $inc: { sessionVersion: 1 } },
    { session, returnDocument: 'after' },
  ).lean();
  if (!rotated) throw new Error('Session changed during membership creation.');
  await advanceSessionVersion(user.id, sessionVersion, session);
  return { value, expires: rotated.expiresAt };
}

export const currentAccount = cache(async function currentAccount() {
  return resolveSession((await cookies()).get(sessionName)?.value);
});

export function csrfToken(raw: string) {
  return digest('team-csrf:' + raw);
}

export function matchesCsrf(raw: string, submitted: string | null) {
  return (
    !!submitted &&
    /^[a-f0-9]{64}$/.test(submitted) &&
    timingSafeEqual(Buffer.from(submitted), Buffer.from(csrfToken(raw)))
  );
}
