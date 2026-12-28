import 'server-only';
import { randomInt } from 'node:crypto';
import type { ClientSession } from 'mongoose';
import {
  consumePasswordReset,
  consumeVerification,
  createLocalAccount,
  credentialsFor,
  findIdentity,
  findOrLinkGoogleUser,
  savePasswordReset,
  saveRegistration,
} from '@/modules/auth/auth.repository';
import {
  passwordResetDelivery,
  passwordResetOrigin,
  sendPasswordReset,
} from '@/server/integrations/resend/password-reset';
import { sendVerification, verificationDelivery } from '@/server/integrations/resend/verification';
import { digest, hashPassword, matchesPassword, token } from '@/server/security/credentials';

export const verificationSeconds = 15 * 60;
export const passwordResetSeconds = 15 * 60;

export function localSignInEnabled() {
  return (
    process.env.NODE_ENV === 'development' &&
    process.env.AUTH_DEV_AUTO_LOGIN === '1' &&
    process.env.VERCEL !== '1'
  );
}

export function devAutoVerifyEnabled() {
  return (
    process.env.NODE_ENV === 'development' &&
    process.env.AUTH_DEV_AUTO_VERIFY === '1' &&
    process.env.VERCEL !== '1'
  );
}

export async function register(
  email: string,
  fullName: string,
  password: string,
  reference: string,
) {
  if (devAutoVerifyEnabled()) {
    const user = await createLocalAccount(
      email,
      fullName,
      await hashPassword(password),
      new Date(),
    );
    if (user)
      return {
        status: 'signed-in',
        userId: user._id.toString(),
        sessionVersion: user.sessionVersion,
        localOnly: false,
      } as const;
    const existing = await authenticate(email, password);
    if (existing.status === 'signed-in') return existing;
    return { status: 'duplicate' } as const;
  }
  if (localSignInEnabled()) {
    const user = await createLocalAccount(email, fullName, await hashPassword(password));
    if (user)
      return {
        status: 'signed-in',
        userId: user._id.toString(),
        sessionVersion: user.sessionVersion,
        localOnly: true,
      } as const;
    // A previous signup may be waiting for a code. Never replace its password.
    const existing = await authenticate(email, password);
    if (existing.status === 'signed-in') return existing;
    return { status: 'duplicate' } as const;
  }
  const delivery = verificationDelivery();
  const challenge = token();
  const code = randomInt(10000000, 100000000).toString();
  const saved = await saveRegistration(email, fullName, await hashPassword(password), {
    digest: digest(challenge + ':' + code),
    expiresAt: new Date(Date.now() + verificationSeconds * 1000),
  });
  if (saved) await sendVerification(email, code, reference);
  // Give the same challenge format and public response even for existing accounts.
  return { status: 'pending', challenge, delivery } as const;
}

export function verify(challenge: string, code: string) {
  return consumeVerification(digest(challenge + ':' + code));
}

export async function requestPasswordReset(
  email: string,
  requestOrigin: string,
  reference: string,
) {
  const delivery = passwordResetDelivery();
  const origin = passwordResetOrigin(requestOrigin);
  const rawToken = token();
  const saved = await savePasswordReset(email, {
    digest: digest(rawToken),
    expiresAt: new Date(Date.now() + passwordResetSeconds * 1000),
  });
  if (saved) {
    await sendPasswordReset(email, `${origin}/reset-password#token=${rawToken}`, reference);
  }
  return { status: 'accepted', delivery } as const;
}

export async function resetPassword(
  rawToken: string,
  newPassword: string,
  onReset: (userId: string, session: ClientSession) => Promise<void>,
) {
  const passwordHash = await hashPassword(newPassword);
  return consumePasswordReset(digest(rawToken), passwordHash, onReset);
}

export async function authenticate(email: string, password: string) {
  const user = await credentialsFor(email);
  const matches = await matchesPassword(password, user?.passwordHash);
  if (!matches || !user) return { status: 'invalid' } as const;
  if (!user.verifiedAt && !localSignInEnabled()) return { status: 'unverified' } as const;
  return {
    status: 'signed-in',
    localOnly: !user.verifiedAt,
    userId: user._id.toString(),
    sessionVersion: user.sessionVersion,
  } as const;
}

export async function signInWithGoogle(profile: { sub: string; email: string; fullName: string }) {
  const emailKey = profile.email.trim().toLowerCase();
  const safeName = (profile.fullName.trim() || emailKey.split('@')[0] || 'Member').slice(0, 100);
  return findOrLinkGoogleUser({ sub: profile.sub, emailKey, fullName: safeName });
}

export function sessionIdentity(userId: string, sessionVersion: number, localOnly: boolean) {
  if (localOnly && !localSignInEnabled()) return null;
  return findIdentity(userId, sessionVersion, localOnly);
}

export {
  advanceSessionVersion,
  bumpSessionVersion,
  findUserEmails,
  findUserNames,
  localDraftFor,
  updateLocalDraft,
} from '@/modules/auth/auth.repository';
