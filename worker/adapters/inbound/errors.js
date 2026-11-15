import { StudioError } from '../../domain/errors.js';

export class AuthenticationError extends StudioError {}
export class UnknownToolError extends StudioError {}
export class UnsupportedResourceError extends StudioError {}
export class ForbiddenError extends StudioError {
  constructor() {
    super('Forbidden');
    this.httpStatus = 403;
  }
}

/** Expected transport failures that keep the existing plain-text wire response. */
export class HttpResponseError extends StudioError {
  constructor(body, httpStatus) {
    super(body || 'Method not allowed');
    Object.assign(this, { body, httpStatus });
  }
}
export class MethodNotAllowedError extends HttpResponseError {
  constructor(body = null) {
    super(body, 405);
  }
}
export class DownloadNotFoundError extends HttpResponseError {
  constructor(message) {
    super(message, 404);
  }
}
