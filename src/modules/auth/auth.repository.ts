import 'server-only';
import type { ClientSession } from 'mongoose';
import type { Plan } from '@/modules/onboarding/onboarding.model';
import { User } from '@/modules/auth/auth.model';
import { signAvatarUrl } from '@/modules/auth/avatar.service';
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

export async function savePasswordReset(
  emailKey: string,
  passwordReset: { digest: string; expiresAt: Date },
) {
  await connectMongoDB();
  const result = await User.updateOne(
    { emailKey, verifiedAt: { $ne: null } },
    { $set: { passwordReset } },
    { runValidators: true },
  );
  return result.matchedCount === 1;
}

export async function consumePasswordReset(
  digest: string,
  passwordHash: string,
  onReset: (userId: string, session: ClientSession) => Promise<void>,
) {
  const connection = await connectMongoDB();
  const session = await connection.startSession();
  let updated = false;
  try {
    await session.withTransaction(async () => {
      updated = false;
      const user = await User.findOneAndUpdate(
        {
          verifiedAt: { $ne: null },
          'passwordReset.digest': digest,
          'passwordReset.expiresAt': { $gt: new Date() },
        },
        {
          $set: { passwordHash },
          $unset: { passwordReset: 1 },
          $inc: { sessionVersion: 1 },
        },
        { session, returnDocument: 'after' },
      ).lean();
      if (!user) return;
      await onReset(user._id.toString(), session);
      updated = true;
    });
  } finally {
    await session.endSession();
  }
  return updated;
}

export async function credentialsFor(emailKey: string) {
  await connectMongoDB();
  return User.findOne({ emailKey }).select('+passwordHash').lean();
}

export async function findOrLinkGoogleUser(profile: {
  sub: string;
  emailKey: string;
  fullName: string;
}): Promise<
  | { status: 'signed-in'; userId: string; sessionVersion: number; localOnly: false }
  | { status: 'conflict' }
> {
  await connectMongoDB();

  const bySub = await User.findOne({ googleSub: profile.sub }).lean();
  if (bySub) {
    return {
      status: 'signed-in',
      userId: bySub._id.toString(),
      sessionVersion: bySub.sessionVersion,
      localOnly: false,
    };
  }

  const byEmail = await User.findOne({ emailKey: profile.emailKey }).select('+googleSub').lean();
  if (byEmail) {
    if (byEmail.googleSub && byEmail.googleSub !== profile.sub) {
      return { status: 'conflict' };
    }
    const now = new Date();
    if (byEmail.verifiedAt) {
      const linked = await User.findOneAndUpdate(
        {
          _id: byEmail._id,
          verifiedAt: { $ne: null },
          $or: [{ googleSub: { $exists: false } }, { googleSub: profile.sub }],
        },
        { $set: { googleSub: profile.sub } },
        { returnDocument: 'after' },
      ).lean();
      if (!linked) return { status: 'conflict' };
      return {
        status: 'signed-in',
        userId: linked._id.toString(),
        sessionVersion: linked.sessionVersion,
        localOnly: false,
      };
    }

    // Prevent pre-account takeover: discard any unverified password/challenge before linking Google.
    const claimed = await User.findOneAndUpdate(
      { _id: byEmail._id, verifiedAt: null },
      {
        $set: {
          googleSub: profile.sub,
          verifiedAt: now,
          ...(profile.fullName && { fullName: profile.fullName }),
        },
        $unset: { passwordHash: 1, verification: 1, localDraft: 1 },
        $inc: { sessionVersion: 1 },
      },
      { returnDocument: 'after' },
    ).lean();
    if (claimed) {
      return {
        status: 'signed-in',
        userId: claimed._id.toString(),
        sessionVersion: claimed.sessionVersion,
        localOnly: false,
      };
    }
    const reread = await User.findOne({ googleSub: profile.sub }).lean();
    if (reread) {
      return {
        status: 'signed-in',
        userId: reread._id.toString(),
        sessionVersion: reread.sessionVersion,
        localOnly: false,
      };
    }
    return { status: 'conflict' };
  }

  try {
    const created = await User.create({
      emailKey: profile.emailKey,
      fullName: profile.fullName,
      googleSub: profile.sub,
      verifiedAt: new Date(),
    });
    return {
      status: 'signed-in',
      userId: created._id.toString(),
      sessionVersion: created.sessionVersion,
      localOnly: false,
    };
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 11000) {
      const concurrent = await User.findOne({ googleSub: profile.sub }).lean();
      if (concurrent) {
        return {
          status: 'signed-in',
          userId: concurrent._id.toString(),
          sessionVersion: concurrent.sessionVersion,
          localOnly: false,
        };
      }
      return { status: 'conflict' };
    }
    throw error;
  }
}

export async function findIdentity(userId: string, sessionVersion: number, localOnly: boolean) {
  await connectMongoDB();
  const user = await User.findOne({
    _id: userId,
    sessionVersion,
    verifiedAt: localOnly ? null : { $ne: null },
  }).lean();
  if (!user) return null;
  const avatarUrl = await signAvatarUrl(user.avatarKey);
  return { id: user._id.toString(), fullName: user.fullName, email: user.emailKey, avatarUrl };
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
