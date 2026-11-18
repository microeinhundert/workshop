import { taggedError } from '@/shared/lib/tagged-error';

export class AuthenticationError extends taggedError('AuthenticationError') {}

export class UnknownToolError extends taggedError('UnknownToolError') {}

export class UnsupportedResourceError extends taggedError('UnsupportedResourceError') {}

export class ForbiddenError extends taggedError('ForbiddenError') {
  override readonly httpStatus = 403;
  constructor() {
    super('Forbidden');
  }
}

export class MethodNotAllowedError extends taggedError('MethodNotAllowedError') {
  readonly body: string | null;
  override readonly httpStatus = 405;
  constructor(body: string | null = null) {
    super(body ?? 'Method not allowed');
    this.body = body;
  }
}

export class DownloadNotFoundError extends taggedError('DownloadNotFoundError') {
  readonly body: string;
  override readonly httpStatus = 404;
  constructor(message: string) {
    super(message);
    this.body = message;
  }
}

export type InboundFailure = AuthenticationError | DownloadNotFoundError | ForbiddenError | MethodNotAllowedError | UnknownToolError | UnsupportedResourceError;
