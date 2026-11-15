import { StudioError } from '../../domain/errors.js';

export class BflError extends StudioError {}
export class CredentialConfigurationError extends StudioError {}
export class AttachmentError extends StudioError {
  constructor(
    code,
    message,
    { retryable = false, httpStatus, stage = 'download' } = {},
  ) {
    super(message);
    Object.assign(this, { code, retryable, httpStatus, stage });
  }
}
