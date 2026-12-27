import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';

export const googleOAuthCookieName = '__Host-mmm-oauth';
export const googleOAuthMaxAgeSeconds = 10 * 60;

export type GoogleOAuthCookiePayload = {
  state: string;
  nonce: string;
  codeVerifier: string;
  exp: number;
};

export type GoogleIdentityProfile = {
  sub: string;
  email: string;
  fullName: string;
};

export function googleAuthConfig(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.GOOGLE_AUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_AUTH_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function googleCallbackUrl(requestUrlOrigin: string): string | null {
  const configured = process.env.APP_ORIGIN?.trim().replace(/\/+$/, '');
  if (configured) return `${configured}/api/v1/auth/google/callback`;
  if (
    process.env.NODE_ENV === 'development' &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(requestUrlOrigin)
  ) {
    return `${requestUrlOrigin}/api/v1/auth/google/callback`;
  }
  return null;
}

export function createGoogleAuthUrl(redirectUri: string): {
  authUrl: string;
  cookiePayload: GoogleOAuthCookiePayload;
} | null {
  const config = googleAuthConfig();
  if (!config) return null;
  const state = randomBytes(32).toString('base64url');
  const nonce = randomBytes(32).toString('base64url');
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');

  const client = new OAuth2Client(config.clientId, config.clientSecret, redirectUri);
  const authUrl = client.generateAuthUrl({
    scope: ['openid', 'email', 'profile'],
    state,
    nonce,
    prompt: 'select_account',
    code_challenge: codeChallenge,
    code_challenge_method: CodeChallengeMethod.S256,
  });

  return {
    authUrl,
    cookiePayload: {
      state,
      nonce,
      codeVerifier,
      exp: Date.now() + googleOAuthMaxAgeSeconds * 1000,
    },
  };
}

export function safeEqualStrings(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function parseGoogleOAuthCookie(raw?: string): GoogleOAuthCookiePayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, 'base64url').toString(),
    ) as Partial<GoogleOAuthCookiePayload>;
    if (
      typeof parsed.state !== 'string' ||
      typeof parsed.nonce !== 'string' ||
      typeof parsed.codeVerifier !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return {
      state: parsed.state,
      nonce: parsed.nonce,
      codeVerifier: parsed.codeVerifier,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function serializeGoogleOAuthCookie(payload: GoogleOAuthCookiePayload): string {
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

export function validateGoogleIdTokenPayload(
  payload:
    | {
        iss?: string;
        aud?: string | string[];
        nonce?: string;
        sub?: string;
        email?: string;
        email_verified?: boolean;
        name?: string;
      }
    | undefined,
  expectedClientId: string,
  expectedNonce: string,
): GoogleIdentityProfile | null {
  if (!payload) return null;
  const validIssuer =
    payload.iss === 'https://accounts.google.com' || payload.iss === 'accounts.google.com';
  const validAud = payload.aud === expectedClientId;
  const validNonce =
    typeof payload.nonce === 'string' && safeEqualStrings(payload.nonce, expectedNonce);
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
  if (
    !validIssuer ||
    !validAud ||
    !validNonce ||
    typeof payload.sub !== 'string' ||
    !payload.sub ||
    payload.email_verified !== true ||
    !validEmail
  ) {
    return null;
  }
  const fullName = typeof payload.name === 'string' ? payload.name.trim().slice(0, 100) : '';
  return { sub: payload.sub, email, fullName };
}

export async function exchangeGoogleCode(params: {
  code: string;
  redirectUri: string;
  codeVerifier: string;
  expectedNonce: string;
}): Promise<GoogleIdentityProfile | null> {
  const config = googleAuthConfig();
  if (!config) return null;
  const client = new OAuth2Client(config.clientId, config.clientSecret, params.redirectUri);
  const { tokens } = await client.getToken({
    code: params.code,
    codeVerifier: params.codeVerifier,
    redirect_uri: params.redirectUri,
  });
  if (!tokens.id_token) return null;
  const ticket = await client.verifyIdToken({
    idToken: tokens.id_token,
    audience: config.clientId,
  });
  return validateGoogleIdTokenPayload(ticket.getPayload(), config.clientId, params.expectedNonce);
}
