import { Option, Result } from 'effect';
import { Headers, Url } from 'effect/http';

import { AuthenticationError, DownloadNotFoundError } from '@/app/http/errors';
import { presentText } from '@/shared/lib/text';
import { ValidationError } from '@/shared/model/domain-errors';
import { type Identifier, requireIdentifier } from '@/shared/model/identity';

/**
 * Header in which the ChatGPT host forwards the id of the signed-in user.
 */
const AUTHENTICATED_USER_HEADER = 'oai-authenticated-user-id';

/**
 * Parses the absolute URL of an incoming request; the runtime only hands over valid URLs.
 */
export const requireRequestUrl = (href: string) => {
  return Result.mapError(Url.fromString(href), () => {
    return ValidationError.make({ message: 'Invalid request URL' });
  });
};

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

/**
 * Requires a stored result before it is streamed as a download.
 */
export const requireDownloadAsset = <Asset>(asset: Option.Option<Asset>) => {
  return Result.fromOption(asset, () => {
    return DownloadNotFoundError.make({ message: 'Result not stored' });
  });
};
