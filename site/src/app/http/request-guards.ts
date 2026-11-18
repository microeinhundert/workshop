import { Option, Predicate, Result } from 'effect';
import { Headers, type HttpServerRequest, Url } from 'effect/http';

import { AuthenticationError, DownloadNotFoundError, ForbiddenError, MethodNotAllowedError, UnsupportedResourceError } from '@/app/http/errors';
import { presentText } from '@/shared/lib/text';
import { ValidationError } from '@/shared/model/domain-errors';
import { requireIdentifier } from '@/shared/model/identity';

/**
 * The parts of an incoming request the guards inspect: its method and its lower-cased headers.
 */
export type GuardedRequest = Pick<HttpServerRequest.HttpServerRequest, 'headers' | 'method'>;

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
export const requireAuthenticatedUser = (request: GuardedRequest): Result.Result<string, AuthenticationError | ValidationError> => {
  const userId = Option.flatMap(Headers.get(request.headers, AUTHENTICATED_USER_HEADER), presentText);

  if (Option.isNone(userId)) {
    return Result.fail(AuthenticationError.make({ message: 'Sign in to your private Studio to continue' }));
  }

  return requireIdentifier(userId.value);
};

/**
 * Requires a same-origin POST for state-changing requests, which blocks cross-site form and fetch writes.
 */
export const requireApiWrite = (request: GuardedRequest, url: URL) => {
  const isSameOrigin = Option.contains(Headers.get(request.headers, 'origin'), url.origin);

  if (request.method !== 'POST' || !isSameOrigin) {
    return Result.fail(ForbiddenError.make());
  }

  return Result.succeed(undefined);
};

/**
 * Rejects MCP resource reads, because the plugin answers in chat and ships no custom UI resources.
 */
export const requireSupportedResourceMethod = (method: string) => {
  if (method === 'resources/read') {
    return Result.fail(UnsupportedResourceError.make({ message: 'This plugin uses conversational chat; custom UI is disabled' }));
  }

  return Result.succeed(undefined);
};

/**
 * Requires the given HTTP method, answering any other one with a plain-text 405.
 */
export const requireRequestMethod = (request: GuardedRequest, method: string) => {
  if (request.method !== method) {
    return Result.fail(MethodNotAllowedError.make());
  }

  return Result.succeed(undefined);
};

/**
 * Requires a `/<kind>/<draftId>/<requestId>` path, split on slashes, before the ids are read from it.
 */
export const requireDownloadPath = (parts: readonly string[]) => {
  if (!Predicate.isTupleOf(parts, 4)) {
    return Result.fail(DownloadNotFoundError.make({ message: 'Not found' }));
  }

  return Result.succeed(parts);
};

/**
 * Requires a stored result before it is streamed as a download.
 */
export const requireDownloadAsset = <Asset>(asset: Asset | null) => {
  if (asset === null) {
    return Result.fail(DownloadNotFoundError.make({ message: 'Result not stored' }));
  }

  return Result.succeed(asset);
};
