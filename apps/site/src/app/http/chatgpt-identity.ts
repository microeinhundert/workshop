import { Function, Match, Predicate, Result } from 'effect';
import { Headers } from 'effect/http';
import { type AuthScheme, type AuthSchemeFailure, type BadAuth, requireAuth } from 'remix/middleware/auth';

import { requireAuthenticatedUser } from '#src/app/http/authenticated-user.ts';
import { failureResponse } from '#src/app/http/error-responses.ts';
import { AuthenticationError } from '#src/app/http/inbound-failures.ts';
import type { UserId } from '#src/shared/model/identifiers.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Message of the 401 answered to a request without a signed-in ChatGPT user.
 */
const SIGN_IN_MESSAGE = 'Sign in to your private Studio to continue';

/**
 * The auth outcome of a rejected identity header: an absent user stays anonymous, a malformed id fails.
 */
const schemeFailure = (failure: AuthenticationError | ValidationError): AuthSchemeFailure | null => {
  return Match.valueTags(failure, {
    AuthenticationError: Function.constNull,
    ValidationError: (invalid): AuthSchemeFailure => {
      return {
        code: 'invalid_credentials',
        message: invalid.message,
        status: 'failure',
      };
    },
  });
};

/**
 * Authenticates the ChatGPT user the Sites platform forwards in `oai-authenticated-user-id`, decoded as an
 * {@link UserId} because it becomes the user's storage namespace. The platform owns sign-in and sign-out.
 */
export const chatGptUserScheme: AuthScheme<UserId> = {
  authenticate: (context) => {
    return Result.match(requireAuthenticatedUser(Headers.fromInput(context.headers)), {
      onFailure: schemeFailure,
      onSuccess: (identity) => {
        return {
          identity,
          status: 'success',
        };
      },
    });
  },
  name: 'chatgpt',
};

/**
 * The typed failure of a request that is not signed in: a malformed id is invalid input, a missing one needs sign-in.
 */
const authFailure = (auth: BadAuth) => {
  if (Predicate.isUndefined(auth.error)) {
    return AuthenticationError.make({
      message: SIGN_IN_MESSAGE,
    });
  }

  return ValidationError.make({
    message: auth.error.message,
  });
};

/**
 * Admits only signed-in ChatGPT users and answers everyone else with the typed failure's response.
 */
export const requireChatGptUser = requireAuth<UserId>({
  onFailure: (_context, auth) => {
    return failureResponse(authFailure(auth));
  },
});
