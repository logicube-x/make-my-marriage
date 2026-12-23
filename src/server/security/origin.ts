import 'server-only';

export function validOrigin(headers: Headers) {
  const origin = headers.get('origin');
  if (!origin || headers.get('sec-fetch-site') === 'cross-site') return false;
  if (process.env.APP_ORIGIN) return origin === process.env.APP_ORIGIN;
  return (
    process.env.NODE_ENV === 'development' &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) &&
    origin === 'http://' + headers.get('host')
  );
}
