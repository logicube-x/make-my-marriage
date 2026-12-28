export function credentialsSchema(body: Record<string, unknown>, signup: boolean) {
  const { email, password, fullName } = body;
  if (
    Object.keys(body).some(
      (key) => !['email', 'password', ...(signup ? ['fullName'] : [])].includes(key),
    )
  )
    return null;
  if (
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    email.length > 254 ||
    !/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(email.trim()) ||
    password.length < (signup ? 8 : 1) ||
    password.length > 256
  )
    return null;
  if (
    signup &&
    (typeof fullName !== 'string' ||
      !fullName.trim() ||
      fullName.length > 100 ||
      /\p{Cc}/u.test(fullName))
  )
    return null;
  return {
    email: email.trim().toLowerCase(),
    password,
    fullName: typeof fullName === 'string' ? fullName.trim() : '',
  };
}

export function verificationSchema(body: Record<string, unknown>) {
  return Object.keys(body).length === 1 &&
    typeof body.token === 'string' &&
    /^\d{8}$/.test(body.token)
    ? body.token
    : null;
}

export function forgotPasswordSchema(body: Record<string, unknown>) {
  if (Object.keys(body).length !== 1 || typeof body.email !== 'string') return null;
  const email = body.email.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(email)) return null;
  return { email };
}

export function resetPasswordSchema(body: Record<string, unknown>) {
  const keys = Object.keys(body);
  if (keys.length !== 2 || !('token' in body) || !('password' in body)) return null;
  const { token, password } = body;
  if (
    typeof token !== 'string' ||
    !/^[A-Za-z0-9_-]{43}$/.test(token) ||
    typeof password !== 'string' ||
    password.length < 8 ||
    password.length > 256
  )
    return null;
  return { token, password };
}
