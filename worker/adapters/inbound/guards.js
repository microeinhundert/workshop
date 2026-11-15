import { identifier } from '../../domain/identity.js';
import {
  AuthenticationError,
  UnknownToolError,
  UnsupportedResourceError,
  ForbiddenError,
  MethodNotAllowedError,
  DownloadNotFoundError,
} from './errors.js';

export function requireAuthenticatedUser(request) {
  const userId = request.headers.get('oai-authenticated-user-id');
  if (!userId)
    throw new AuthenticationError('Sign in to your private Studio to continue');
  return identifier(userId);
}
export function requireApiWrite(request, url) {
  if (request.method !== 'POST' || request.headers.get('origin') !== url.origin)
    throw new ForbiddenError();
}
export function requireTool(routes, name) {
  if (!Object.hasOwn(routes, name)) throw new UnknownToolError('Unknown tool');
  return routes[name];
}
export function requireSupportedResourceMethod(method) {
  if (method === 'resources/read')
    throw new UnsupportedResourceError(
      'This plugin uses conversational chat; custom UI is disabled',
    );
}

export function requireRequestMethod(request, method, body = null) {
  if (request.method !== method) throw new MethodNotAllowedError(body);
}
export function requireDownloadPath(parts) {
  if (parts.length !== 4) throw new DownloadNotFoundError('Not found');
}
export function requireDownloadAsset(asset) {
  if (!asset) throw new DownloadNotFoundError('Result not stored');
  return asset;
}
