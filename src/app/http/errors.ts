import { taggedError } from '@/shared/lib/tagged-error';

export class AuthenticationError extends taggedError('AuthenticationError') {}

export class UnknownToolError extends taggedError('UnknownToolError') {}

export class UnsupportedResourceError extends taggedError('UnsupportedResourceError') {}

export class ForbiddenError extends taggedError('ForbiddenError') {
  override readonly httpStatus = 403;

  /**
   * Rejects a cross-origin or non-POST write with the fixed message clients already rely on.
   */
  constructor() {
    super('Forbidden');
  }
}

export class MethodNotAllowedError extends taggedError('MethodNotAllowedError') {
  readonly body: null | string;
  override readonly httpStatus = 405;

  /**
   * Keeps the optional plain-text response body; without one the response has an empty body.
   */
  constructor(body: null | string = null) {
    super(body ?? 'Method not allowed');
    this.body = body;
  }
}

export class DownloadNotFoundError extends taggedError('DownloadNotFoundError') {
  readonly body: string;
  override readonly httpStatus = 404;

  /**
   * Uses the message as the plain-text response body of the 404.
   */
  constructor(message: string) {
    super(message);
    this.body = message;
  }
}

export type InboundFailure = AuthenticationError | DownloadNotFoundError | ForbiddenError | MethodNotAllowedError | UnknownToolError | UnsupportedResourceError;
