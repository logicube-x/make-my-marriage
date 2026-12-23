import 'server-only';
import { User } from '@/modules/auth/auth.model';
import { connectMongoDB } from '@/server/mongodb';

export async function createLocalAccount(emailKey: string, fullName: string, passwordHash: string) {
  await connectMongoDB();
  try {
    return await User.create({ emailKey, fullName, passwordHash });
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
      { $set: { fullName, passwordHash, verification } },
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
