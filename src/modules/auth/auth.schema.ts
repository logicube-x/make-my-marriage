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
