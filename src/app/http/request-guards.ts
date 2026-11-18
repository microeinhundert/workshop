import { Result } from 'effect';

import { AuthenticationError, DownloadNotFoundError, ForbiddenError, MethodNotAllowedError, UnsupportedResourceError } from '@/app/http/errors';
import type { ValidationError } from '@/shared/model/domain-errors';
import { requireIdentifier } from '@/shared/model/identity';

export function requireAuthenticatedUser(request: Request): Result.Result<string, AuthenticationError | ValidationError> {
  const id = request.headers.get('oai-authenticated-user-id');
  return id ? requireIdentifier(id) : Result.fail(new AuthenticationError('Sign in to your private Studio to continue'));
}

export const requireApiWrite = (request: Request, url: URL) => {
  return request.method === 'POST' && request.headers.get('origin') === url.origin ? Result.succeed(undefined) : Result.fail(new ForbiddenError());
};

export const requireSupportedResourceMethod = (method: string) => {
  return method === 'resources/read' ? Result.fail(new UnsupportedResourceError('This plugin uses conversational chat; custom UI is disabled')) : Result.succeed(undefined);
};

export const requireRequestMethod = (request: Request, method: string, body: null | string = null) => {
  return request.method === method ? Result.succeed(undefined) : Result.fail(new MethodNotAllowedError(body));
};

export const requireDownloadPath = (parts: string[]) => {
  return parts.length === 4 ? Result.succeed(parts) : Result.fail(new DownloadNotFoundError('Not found'));
};

export const requireDownloadAsset = <A>(asset: A | null) => {
  return asset ? Result.succeed(asset) : Result.fail(new DownloadNotFoundError('Result not stored'));
};
