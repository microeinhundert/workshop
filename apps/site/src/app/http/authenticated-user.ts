import { Option, Result } from 'effect';
import { Headers } from 'effect/http';

import { AuthenticationError } from '#src/app/http/inbound-failures.ts';
import { presentText } from '#src/shared/lib/present-text.ts';
import { type Identifier, requireIdentifier } from '#src/shared/model/identifiers.ts';
import type { ValidationError } from '#src/shared/model/studio-failures.ts';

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
    return AuthenticationError.make({
      message: 'Sign in to your private Studio to continue',
    });
  });

  return Result.flatMap(signedIn, requireIdentifier);
};
