import { Result } from 'effect';

import { AuthenticationError, DownloadNotFoundError, ForbiddenError, MethodNotAllowedError, UnsupportedResourceError } from '@/app/http/errors';
import type { ValidationError } from '@/shared/model/domain-errors';
import { requireIdentifier } from '@/shared/model/identity';

/**
 * Header in which the ChatGPT host forwards the id of the signed-in user.
 */
const AUTHENTICATED_USER_HEADER = 'oai-authenticated-user-id';

/**
 * Requires a signed-in user and validates the forwarded id before it is used as a storage namespace.
 */
export const requireAuthenticatedUser = (request: Request): Result.Result<string, AuthenticationError | ValidationError> => {
  const userId = request.headers.get(AUTHENTICATED_USER_HEADER);

  if (userId === null || userId === '') {
    return Result.fail(new AuthenticationError('Sign in to your private Studio to continue'));
  }

  return requireIdentifier(userId);
};

/**
 * Requires a same-origin POST for state-changing requests, which blocks cross-site form and fetch writes.
 */
export const requireApiWrite = (request: Request, url: URL) => {
  if (request.method !== 'POST' || request.headers.get('origin') !== url.origin) {
    return Result.fail(new ForbiddenError());
  }

  return Result.succeed(undefined);
};

/**
 * Rejects MCP resource reads, because the plugin answers in chat and ships no custom UI resources.
 */
export const requireSupportedResourceMethod = (method: string) => {
  if (method === 'resources/read') {
    return Result.fail(new UnsupportedResourceError('This plugin uses conversational chat; custom UI is disabled'));
  }

  return Result.succeed(undefined);
};

/**
 * Requires the given HTTP method; the optional body becomes the plain-text 405 response.
 */
export const requireRequestMethod = (request: Request, method: string, body: null | string = null) => {
  if (request.method !== method) {
    return Result.fail(new MethodNotAllowedError(body));
  }

  return Result.succeed(undefined);
};

/**
 * Requires a `/<kind>/<draftId>/<requestId>` path, split on slashes, before the ids are read from it.
 */
export const requireDownloadPath = (parts: string[]) => {
  if (parts.length !== 4) {
    return Result.fail(new DownloadNotFoundError('Not found'));
  }

  return Result.succeed(parts);
};

/**
 * Requires a stored result before it is streamed as a download.
 */
export const requireDownloadAsset = <Asset>(asset: Asset | null) => {
  if (asset === null) {
    return Result.fail(new DownloadNotFoundError('Result not stored'));
  }

  return Result.succeed(asset);
};
