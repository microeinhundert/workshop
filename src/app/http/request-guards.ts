import { Result } from 'effect';

import { AuthenticationError, DownloadNotFoundError, ForbiddenError, MethodNotAllowedError, UnsupportedResourceError } from '@/app/http/errors';
import type { ValidationError } from '@/shared/model/domain-errors';
import { requireIdentifier } from '@/shared/model/identity';

const AUTHENTICATED_USER_HEADER = 'oai-authenticated-user-id';

export const requireAuthenticatedUser = (request: Request): Result.Result<string, AuthenticationError | ValidationError> => {
  const userId = request.headers.get(AUTHENTICATED_USER_HEADER);
  if (userId === null || userId === '') {
    return Result.fail(new AuthenticationError('Sign in to your private Studio to continue'));
  }
  return requireIdentifier(userId);
};

export const requireApiWrite = (request: Request, url: URL) => {
  if (request.method !== 'POST' || request.headers.get('origin') !== url.origin) {
    return Result.fail(new ForbiddenError());
  }
  return Result.succeed(undefined);
};

export const requireSupportedResourceMethod = (method: string) => {
  if (method === 'resources/read') {
    return Result.fail(new UnsupportedResourceError('This plugin uses conversational chat; custom UI is disabled'));
  }
  return Result.succeed(undefined);
};

export const requireRequestMethod = (request: Request, method: string, body: string | null = null) => {
  if (request.method !== method) {
    return Result.fail(new MethodNotAllowedError(body));
  }
  return Result.succeed(undefined);
};

export const requireDownloadPath = (parts: string[]) => {
  if (parts.length !== 4) {
    return Result.fail(new DownloadNotFoundError('Not found'));
  }
  return Result.succeed(parts);
};

export const requireDownloadAsset = <Asset>(asset: Asset | null) => {
  if (asset === null) {
    return Result.fail(new DownloadNotFoundError('Result not stored'));
  }
  return Result.succeed(asset);
};
