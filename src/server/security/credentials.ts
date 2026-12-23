import 'server-only';
import { argon2, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export function token() {
  return randomBytes(32).toString('base64url');
}

export function digest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

const prefix = '$argon2id$v=19$m=19456,t=2,p=1$';

function derive(message: string, nonce: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    argon2(
      'argon2id',
      { message, nonce, parallelism: 1, tagLength: 32, memory: 19456, passes: 2 },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

const encode = (value: Buffer) => value.toString('base64').replace(/=+$/, '');

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return prefix + encode(salt) + '$' + encode(await derive(password, salt));
}

export async function matchesPassword(password: string, encoded?: string | null) {
  // Also run the KDF when the account has no usable password.
  const [salt, expected] = encoded?.startsWith(prefix)
    ? encoded.slice(prefix.length).split('$')
    : [];
  const key = await derive(password, salt ? Buffer.from(salt, 'base64') : randomBytes(16));
  const target = Buffer.from(expected ?? '', 'base64');
  return target.length === key.length && timingSafeEqual(target, key);
}
