import { taggedError } from '@/shared/lib/tagged-error';
import type { DomainError } from '@/shared/model/domain-errors';

export class NotFoundError extends taggedError('NotFoundError') {}

export class ConnectionRequiredError extends taggedError('ConnectionRequiredError') {}

export class ResultUnavailableError extends taggedError('ResultUnavailableError') {}

export class PreviewUnavailableError extends taggedError('PreviewUnavailableError') {
  override readonly code = 'PREVIEW_UNAVAILABLE';
}

export class StorageConflictError extends taggedError('StorageConflictError') {}

export class BflError extends taggedError('BflError') {}

export class CredentialConfigurationError extends taggedError('CredentialConfigurationError') {}

export class OperationError extends taggedError('OperationError') {}

export interface AttachmentDiagnostics {
  httpStatus?: number;
  retryable?: boolean;
  stage?: string;
  urlHost?: null | string;
  urlRejection?: string;
}

export class AttachmentError extends taggedError('AttachmentError') {
  override readonly code: string;
  override readonly retryable: boolean;
  override readonly stage: string;

  /**
   * Creates an attachment failure with a machine-readable code and optional diagnostics.
   * Unless the diagnostics say otherwise, the failure is not retryable and happened during the download stage.
   */
  constructor(code: string, message: string, diagnostics: AttachmentDiagnostics = {}) {
    super(message);
    this.code = code;
    this.retryable = diagnostics.retryable ?? false;
    this.stage = diagnostics.stage ?? 'download';
    Object.assign(this, diagnostics);
  }
}

export type StudioFailure =
  | AttachmentError
  | BflError
  | ConnectionRequiredError
  | CredentialConfigurationError
  | DomainError
  | NotFoundError
  | OperationError
  | PreviewUnavailableError
  | ResultUnavailableError
  | StorageConflictError;
