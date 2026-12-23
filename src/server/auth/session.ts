import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { Schema, model, models, type Model, type InferSchemaType, type Types } from 'mongoose';
import { sessionIdentity } from '@/modules/auth/auth.service';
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
  (models.TeamSession as Model<SessionRecord> | undefined) ??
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
  const db = await connectMongoDB();
  const session = await TeamSession.findOne({
    tokenDigest: digest(raw),
    grantId: null,
    userId: { $exists: true },
    expiresAt: { $gt: new Date() },
  }).lean();
  if (!session) return null;
  const user = await sessionIdentity(
    session.userId.toString(),
    session.sessionVersion,
    session.localOnly === true,
  );
  if (!user) return null;
  if (session.localOnly) return { user, membership: null };
  const member = await db
    .collection<{ userId: Types.ObjectId; weddingId: Types.ObjectId; role: string }>('memberships')
    .findOne(
      { userId: session.userId, role: { $in: ['ADMIN', 'ORGANISER'] } },
      { projection: { weddingId: 1, role: 1 } },
    );
  const membership = member ? { weddingId: member.weddingId.toString(), role: member.role } : null;
  return { user, membership };
}

export async function currentAccount() {
  return resolveSession((await cookies()).get(sessionName)?.value);
}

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
