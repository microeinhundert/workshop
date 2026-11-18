import { Schema } from 'effect';

import { FAILURE_FIELDS, GenerationNotReadyError, MissingReferenceError, ValidationError } from '@/shared/model/domain-errors';

/**
 * A requested draft, generation or image does not exist for this user.
 */
export class NotFoundError extends Schema.TaggedError<NotFoundError, { readonly brand: unique symbol }>()('NotFoundError', FAILURE_FIELDS) {}

/**
 * The operation needs a connected image provider credential.
 */
export class ConnectionRequiredError extends Schema.TaggedError<ConnectionRequiredError, { readonly brand: unique symbol }>()('ConnectionRequiredError', FAILURE_FIELDS) {}

/**
 * A generation exists but its result is not stored.
 */
export class ResultUnavailableError extends Schema.TaggedError<ResultUnavailableError, { readonly brand: unique symbol }>()('ResultUnavailableError', FAILURE_FIELDS) {}

/**
 * A preview rendition could not be produced.
 */
export class PreviewUnavailableError extends Schema.TaggedError<PreviewUnavailableError, { readonly brand: unique symbol }>()('PreviewUnavailableError', FAILURE_FIELDS) {}

/**
 * A conditional write lost against a concurrent change.
 */
export class StorageConflictError extends Schema.TaggedError<StorageConflictError, { readonly brand: unique symbol }>()('StorageConflictError', FAILURE_FIELDS) {}

/**
 * The credential encryption key is missing or unusable.
 */
export class CredentialConfigurationError extends Schema.TaggedError<CredentialConfigurationError, { readonly brand: unique symbol }>()('CredentialConfigurationError', FAILURE_FIELDS) {}

/**
 * A foreign operation failed in a way Studio does not classify further.
 */
export class OperationError extends Schema.TaggedError<OperationError, { readonly brand: unique symbol }>()('OperationError', FAILURE_FIELDS) {}

/**
 * BFL refused the API key.
 */
export class BflKeyRejected extends Schema.TaggedError<BflKeyRejected, { readonly brand: unique symbol }>()('BflKeyRejected', {}) {}

/**
 * A BFL request could not be sent or did not succeed.
 */
export class BflRequestFailed extends Schema.TaggedError<BflRequestFailed, { readonly brand: unique symbol }>()('BflRequestFailed', {}) {}

/**
 * A BFL call exceeded its deadline.
 */
export class BflTimedOut extends Schema.TaggedError<BflTimedOut, { readonly brand: unique symbol }>()('BflTimedOut', {}) {}

/**
 * BFL answered with a response Studio cannot use: malformed, redirected, oversized or from an unknown host.
 */
export class BflResponseInvalid extends Schema.TaggedError<BflResponseInvalid, { readonly brand: unique symbol }>()('BflResponseInvalid', {}) {}

/**
 * A call to the BFL image provider failed, for one of the provider reasons.
 */
export class BflError extends Schema.TaggedError<BflError, { readonly brand: unique symbol }>()('BflError', {
  ...FAILURE_FIELDS,
  reason: Schema.Union([BflKeyRejected, BflRequestFailed, BflTimedOut, BflResponseInvalid]),
}) {}

/**
 * The attachment download could not complete; retrying the same file access may succeed.
 */
export class AttachmentDownloadFailed extends Schema.TaggedError<AttachmentDownloadFailed, { readonly brand: unique symbol }>()('AttachmentDownloadFailed', {}) {}

/**
 * The tool call carried no usable native file input.
 */
export class AttachmentFileInputMissing extends Schema.TaggedError<AttachmentFileInputMissing, { readonly brand: unique symbol }>()('AttachmentFileInputMissing', {}) {}

/**
 * The attachment download URL is malformed.
 */
export class AttachmentUrlInvalid extends Schema.TaggedError<AttachmentUrlInvalid, { readonly brand: unique symbol }>()('AttachmentUrlInvalid', {}) {}

/**
 * Studio refused to fetch the attachment download URL; the host is kept only when it is safe to report.
 */
export class AttachmentUrlRejected extends Schema.TaggedError<AttachmentUrlRejected, { readonly brand: unique symbol }>()('AttachmentUrlRejected', {
  host: Schema.NullOr(Schema.String),
  rejection: Schema.String,
}) {}

/**
 * The attachment download answered with a non-success HTTP status.
 */
export class AttachmentHttpFailure extends Schema.TaggedError<AttachmentHttpFailure, { readonly brand: unique symbol }>()('AttachmentHttpFailure', {
  isRetryable: Schema.Boolean,
  status: Schema.Int,
}) {}

/**
 * The attachment exceeds the upload limit.
 */
export class AttachmentTooLarge extends Schema.TaggedError<AttachmentTooLarge, { readonly brand: unique symbol }>()('AttachmentTooLarge', {}) {}

/**
 * The attachment is neither a JPEG nor a PNG.
 */
export class AttachmentFormatUnsupported extends Schema.TaggedError<AttachmentFormatUnsupported, { readonly brand: unique symbol }>()('AttachmentFormatUnsupported', {}) {}

/**
 * The attachment does not decode completely as a single still image.
 */
export class AttachmentImageInvalid extends Schema.TaggedError<AttachmentImageInvalid, { readonly brand: unique symbol }>()('AttachmentImageInvalid', {}) {}

/**
 * Every reason an attachment can fail for.
 */
export const AttachmentReasonSchema = Schema.Union([
  AttachmentDownloadFailed,
  AttachmentFileInputMissing,
  AttachmentUrlInvalid,
  AttachmentUrlRejected,
  AttachmentHttpFailure,
  AttachmentTooLarge,
  AttachmentFormatUnsupported,
  AttachmentImageInvalid,
]).pipe(Schema.toTaggedUnion('_tag'));

/**
 * Every reason an attachment can fail for.
 */
export type AttachmentReason = typeof AttachmentReasonSchema.Type;

/**
 * A chat attachment could not be downloaded or validated, for one of the attachment reasons.
 */
export class AttachmentError extends Schema.TaggedError<AttachmentError, { readonly brand: unique symbol }>()('AttachmentError', {
  ...FAILURE_FIELDS,
  reason: AttachmentReasonSchema,
}) {}

/**
 * Every failure Studio classifies; anything else crossing a foreign boundary becomes an OperationError.
 */
export const StudioFailureSchema = Schema.Union([
  AttachmentError,
  BflError,
  ConnectionRequiredError,
  CredentialConfigurationError,
  GenerationNotReadyError,
  MissingReferenceError,
  NotFoundError,
  OperationError,
  PreviewUnavailableError,
  ResultUnavailableError,
  StorageConflictError,
  ValidationError,
]).pipe(Schema.toTaggedUnion('_tag'));

/**
 * Every failure Studio classifies.
 */
export type StudioFailure = typeof StudioFailureSchema.Type;
