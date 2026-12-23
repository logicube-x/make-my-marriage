import { credentialsSchema } from '@/modules/auth/auth.schema';
import { authenticate } from '@/modules/auth/auth.service';
import { authRoute, failure, invalidInput, signedInResponse, throttle } from '@/server/auth/http';

export const POST = authRoute('login', async (req, body) => {
  const fields = credentialsSchema(body, false);
  if (!fields) return invalidInput();
  const limited = await throttle('login:' + fields.email, 10);
  if (limited) return limited;
  const result = await authenticate(fields.email, fields.password);
  if (result.status === 'invalid')
    return failure(401, 'INVALID_CREDENTIALS', 'The email or password you entered is incorrect.');
  if (result.status === 'unverified')
    return failure(403, 'EMAIL_UNVERIFIED', 'Please verify your email address to continue.');
  return signedInResponse(req, result);
});
