import { StudioError } from '../domain/errors.js';

export class NotFoundError extends StudioError {}
export class ConnectionRequiredError extends StudioError {}
export class ResultUnavailableError extends StudioError {}

export class PreviewUnavailableError extends StudioError {
  constructor(message, options) {
    super(message, options);
    this.code = 'PREVIEW_UNAVAILABLE';
  }
}
