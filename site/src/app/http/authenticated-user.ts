import { Option, Result } from 'effect';
import { Headers } from 'effect/http';

import { AuthenticationError } from '@/app/http/errors';
import { presentText } from '@/shared/lib/text';
import type { ValidationError } from '@/shared/model/domain-errors';
import { type Identifier, requireIdentifier } from '@/shared/model/identity';

/**
 * Header in which the ChatGPT host forwards the id of the signed-in user.
 */
const AUTHENTICATED_USER_HEADER = 'oai-authenticated-user-id';

/**
 * Requires a signed-in user and validates the forwarded id before it is used as a storage namespace.
 */
export const requireAuthenticatedUser = (headers: Headers.Headers): Result.Result<Identifier, AuthenticationError | ValidationError> => {
  const userId = Option.flatMap(Headers.get(headers, AUTHENTICATED_USER_HEADER), presentText);

  const signedIn = Result.fromOption(userId, () => {
    return AuthenticationError.make({ message: 'Sign in to your private Studio to continue' });
  });

  return Result.flatMap(signedIn, requireIdentifier);
};
