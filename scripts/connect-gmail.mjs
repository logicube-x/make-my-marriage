import { randomBytes } from 'node:crypto';
import { readFile, rename, writeFile, unlink } from 'node:fs/promises';
import { createServer } from 'node:http';
import { OAuth2Client, CodeChallengeMethod } from 'google-auth-library';

const redirect = 'http://localhost:3000/api/v1/mail/google/callback';
const scope = 'https://www.googleapis.com/auth/gmail.send';

async function saveConnection(path, email, refresh) {
  if (!/^[a-z0-9._+-]+@[a-z0-9.-]+$/i.test(email) || !/^[-a-zA-Z0-9._~+/=]+$/.test(refresh))
    throw Error();
  const original = await readFile(path, 'utf8');
  const settings = original
    .split(/\r?\n/)
    .filter(
      (line) =>
        !/^\s*(?:export\s+)?(GMAIL_REFRESH_TOKEN|GMAIL_SENDER|INVITATION_PROVIDER)\s*=/.test(line),
    );
  const temp = path + '.' + randomBytes(12).toString('hex');
  try {
    await writeFile(
      temp,
      [
        ...settings,
        'GMAIL_REFRESH_TOKEN=' + refresh,
        'GMAIL_SENDER=' + email.toLowerCase(),
        'INVITATION_PROVIDER=gmail',
        '',
      ].join('\n'),
      { mode: 0o600, flag: 'wx' },
    );
    if ((await readFile(path, 'utf8')) !== original) throw Error();
    await rename(temp, path);
  } finally {
    await unlink(temp).catch(() => {});
  }
}

export async function connect(path, port = 3000) {
  const { GMAIL_CLIENT_ID: id, GMAIL_CLIENT_SECRET: secret, GMAIL_REDIRECT_URI: uri } = process.env;
  if (!id || !secret || uri !== redirect) {
    console.error('Check Gmail credentials and the local redirect URI in .env.local.');
    process.exitCode = 1;
    return;
  }
  const client = new OAuth2Client(id, secret, redirect);
  const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
  const state = randomBytes(32).toString('hex');
  const cookie = randomBytes(32).toString('hex');
  const auth = client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: ['openid', 'email', scope],
    state,
    code_challenge: codeChallenge,
    code_challenge_method: CodeChallengeMethod.S256,
  });
  let used = false;
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    if (
      used ||
      req.method !== 'GET' ||
      req.headers.host !== 'localhost:3000' ||
      !req.url?.startsWith('/')
    )
      return res.writeHead(404).end();
    if (req.url === '/connect-gmail') {
      res.setHeader(
        'Set-Cookie',
        'mmm-gmail=' +
          cookie +
          '; HttpOnly; SameSite=Lax; Max-Age=300; Path=/api/v1/mail/google/callback',
      );
      return res.writeHead(302, { Location: auth }).end();
    }
    const url = new URL('http://localhost:3000' + req.url);
    const code = url.searchParams.get('code');
    if (
      url.origin + url.pathname !== redirect ||
      url.searchParams.get('state') !== state ||
      !req.headers.cookie?.split('; ').includes('mmm-gmail=' + cookie)
    )
      return res.writeHead(400).end('Invalid connection request.');
    used = true;
    clearTimeout(timer);
    res.setHeader(
      'Set-Cookie',
      'mmm-gmail=; HttpOnly; SameSite=Lax; Max-Age=0; Path=/api/v1/mail/google/callback',
    );
    try {
      if (!code) throw Error();
      const { tokens } = await client.getToken({ code, codeVerifier });
      if (!tokens.id_token || !tokens.refresh_token || !tokens.scope?.split(' ').includes(scope))
        throw Error();
      const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: id });
      const profile = ticket.getPayload();
      if (!profile?.email_verified || !profile.email) throw Error();
      await saveConnection(path, profile.email, tokens.refresh_token);
      res.end('Gmail connected. Close this tab and restart Make My Marriage.');
      if (port) console.log('Gmail connected. Run pnpm dev.');
    } catch {
      process.exitCode = 1;
      res
        .writeHead(400)
        .end('Gmail connection failed. Run the setup command again and allow sending.');
      console.error('Gmail setup failed. Check consent, credentials and redirect URI.');
    } finally {
      server.close();
    }
  });
  const timer = setTimeout(() => {
    server.close();
    process.exitCode = 1;
    console.error('Setup timed out. Run again.');
  }, 300000).unref();
  server.on('error', () => {
    process.exitCode = 1;
    console.error('Stop the development server to free port 3000, then try again.');
  });
  return server.listen(
    port,
    '127.0.0.1',
    () =>
      port &&
      console.log(
        'Open http://localhost:3000/connect-gmail on this computer within five minutes. Use the same email as your Make My Marriage account.',
      ),
  );
}
if (import.meta.main)
  connect('.env.local').catch(() => {
    process.exitCode = 1;
    console.error('Unable to start Gmail setup.');
  });
