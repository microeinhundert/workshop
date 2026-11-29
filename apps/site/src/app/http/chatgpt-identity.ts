import { Effect } from 'effect';
import { HttpServerRequest, Url } from 'effect/http';

import { requireAuthenticatedUser } from '#src/app/http/authenticated-user.ts';
import { Viewer } from '#src/app/views/viewer.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * The failure for a request whose URL cannot be parsed; the Workers runtime only hands over absolute URLs.
 */
const invalidRequestUrl = () => {
  return ValidationError.make({
    message: 'Invalid request URL',
  });
};

/**
 * The absolute URL of the current request, from which its public origin is read.
 */
export const requestUrl = Effect.gen(function* () {
  const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;

  return yield* domain(() => {
    return Url.fromString(httpServerRequest.originalUrl);
  }).pipe(Effect.mapError(invalidRequestUrl));
});

/**
 * Admits only signed-in ChatGPT users: the user the Sites platform forwards in `oai-authenticated-user-id`, decoded
 * as a `UserId` because it becomes the user's storage namespace, as the viewer of the request's origin. A request
 * without the header fails with the sign-in failure and a malformed id with a validation failure. The platform owns
 * sign-in and sign-out.
 */
export const requestViewer = Effect.gen(function* () {
  const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;

  const userId = yield* domain(() => {
    return requireAuthenticatedUser(httpServerRequest.headers);
  });

  const url = yield* requestUrl;

  return Viewer.of({
    origin: url.origin,
    userId,
  });
});
