import { Result } from 'effect';
import type { ValidationError } from '../../domain/errors.ts';
import { identifier } from '../../domain/identity.ts';
import {
  AuthenticationError,
  UnsupportedResourceError,
  ForbiddenError,
  MethodNotAllowedError,
  DownloadNotFoundError,
} from './errors.ts';
export function requireAuthenticatedUser(
  request: Request,
): Result.Result<string, ValidationError | AuthenticationError> {
  const id = request.headers.get('oai-authenticated-user-id');
  return id
    ? identifier(id)
    : Result.fail(
        new AuthenticationError('Sign in to your private Studio to continue'),
      );
}
export const requireApiWrite = (request: Request, url: URL) =>
  request.method === 'POST' && request.headers.get('origin') === url.origin
    ? Result.succeed(undefined)
    : Result.fail(new ForbiddenError());
export const requireSupportedResourceMethod = (method: string) =>
  method === 'resources/read'
    ? Result.fail(
        new UnsupportedResourceError(
          'This plugin uses conversational chat; custom UI is disabled',
        ),
      )
    : Result.succeed(undefined);
export const requireRequestMethod = (
  request: Request,
  method: string,
  body: string | null = null,
) =>
  request.method === method
    ? Result.succeed(undefined)
    : Result.fail(new MethodNotAllowedError(body));
export const requireDownloadPath = (parts: string[]) =>
  parts.length === 4
    ? Result.succeed(parts)
    : Result.fail(new DownloadNotFoundError('Not found'));
export const requireDownloadAsset = <A>(asset: A | null) =>
  asset
    ? Result.succeed(asset)
    : Result.fail(new DownloadNotFoundError('Result not stored'));
