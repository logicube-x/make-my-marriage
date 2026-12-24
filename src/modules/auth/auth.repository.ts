import 'server-only';
import type { ClientSession } from 'mongoose';
import type { Plan } from '@/modules/onboarding/onboarding.model';
import { User } from '@/modules/auth/auth.model';
import { connectMongoDB } from '@/server/mongodb';

export async function createLocalAccount(
  emailKey: string,
  fullName: string,
  passwordHash: string,
  verifiedAt?: Date,
) {
  await connectMongoDB();
  try {
    return await User.create({
      emailKey,
      fullName,
      passwordHash,
      ...(verifiedAt && { verifiedAt }),
    });
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 11000) return null;
    throw error;
  }
}

export async function saveRegistration(
  emailKey: string,
  fullName: string,
  passwordHash: string,
  verification: { digest: string; expiresAt: Date },
) {
  await connectMongoDB();
  // A concurrent verification must never allow a subsequent signup to replace credentials.
  try {
    const result = await User.updateOne(
      { emailKey, verifiedAt: null },
      { $set: { fullName, passwordHash, verification }, $unset: { localDraft: 1 } },
      { upsert: true, runValidators: true },
    );
    return result.matchedCount + result.upsertedCount === 1;
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 11000) return false;
    throw error;
  }
}

export async function consumeVerification(digest: string) {
  await connectMongoDB();
  const now = new Date();
  const result = await User.updateOne(
    { verifiedAt: null, 'verification.digest': digest, 'verification.expiresAt': { $gt: now } },
    { $set: { verifiedAt: now }, $unset: { verification: 1 } },
  );
  return result.modifiedCount === 1;
}

export async function credentialsFor(emailKey: string) {
  await connectMongoDB();
  return User.findOne({ emailKey }).select('+passwordHash').lean();
}

export async function findIdentity(userId: string, sessionVersion: number, localOnly: boolean) {
  await connectMongoDB();
  const user = await User.findOne({
    _id: userId,
    sessionVersion,
    verifiedAt: localOnly ? null : { $ne: null },
  }).lean();
  if (!user) return null;
  return { id: user._id.toString(), fullName: user.fullName, email: user.emailKey };
}

export async function findUserNames(userIds: string[]) {
  if (!userIds.length) return new Map<string, string>();
  await connectMongoDB();
  const users = await User.find({ _id: { $in: userIds } })
    .select('fullName')
    .lean();
  return new Map(users.map((user) => [user._id.toString(), user.fullName]));
}

export async function findUserEmails(userIds: string[]) {
  if (!userIds.length) return new Set<string>();
  await connectMongoDB();
  const users = await User.find({ _id: { $in: userIds } })
    .select('emailKey')
    .lean();
  return new Set(users.map((user) => user.emailKey));
}

export async function localDraftFor(userId: string) {
  await connectMongoDB();
  const user = await User.findOne({ _id: userId, verifiedAt: null }).select('localDraft').lean();
  return user?.localDraft ?? null;
}

export async function advanceSessionVersion(
  userId: string,
  version: number,
  session: ClientSession,
) {
  const result = await User.updateOne(
    { _id: userId, verifiedAt: { $ne: null }, sessionVersion: version },
    { $inc: { sessionVersion: 1 } },
    { session },
  );
  if (!result.matchedCount) throw new Error('Account changed during session rotation.');
}

export async function bumpSessionVersion(userId: string, session: ClientSession) {
  await User.updateOne({ _id: userId }, { $inc: { sessionVersion: 1 } }, { session });
}

export async function updateLocalDraft(userId: string, rev: number | null, plan: Plan) {
  await connectMongoDB();
  const result = await User.findOneAndUpdate(
    { _id: userId, verifiedAt: null, 'localDraft.rev': rev },
    { $set: { localDraft: plan } },
    { runValidators: true, returnDocument: 'after', strict: 'throw' },
  )
    .select('localDraft')
    .lean();
  return result?.localDraft?.rev === plan.rev;
}
