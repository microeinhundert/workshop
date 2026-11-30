import { Schema } from 'effect';

import { FAILURE_FIELDS } from '#src/shared/model/failure-fields.ts';

/**
 * The attachment download could not complete; retrying the same file access may succeed.
 */
export class AttachmentDownloadFailed extends Schema.TaggedError<
  AttachmentDownloadFailed,
  {
    readonly brand: unique symbol;
  }
>()('AttachmentDownloadFailed', {}) {}

/**
 * The tool call carried no usable native file input.
 */
export class AttachmentFileInputMissing extends Schema.TaggedError<
  AttachmentFileInputMissing,
  {
    readonly brand: unique symbol;
  }
>()('AttachmentFileInputMissing', {}) {}

/**
 * The attachment download URL is malformed.
 */
export class AttachmentUrlInvalid extends Schema.TaggedError<
  AttachmentUrlInvalid,
  {
    readonly brand: unique symbol;
  }
>()('AttachmentUrlInvalid', {}) {}

/**
 * Studio refused to fetch the attachment download URL; the host is kept only when it is safe to report, and absent
 * otherwise.
 */
export class AttachmentUrlRejected extends Schema.TaggedError<
  AttachmentUrlRejected,
  {
    readonly brand: unique symbol;
  }
>()('AttachmentUrlRejected', {
  host: Schema.optionalKey(Schema.String),
  rejection: Schema.String,
}) {}

/**
 * The attachment download answered with a non-success HTTP status.
 */
export class AttachmentHttpFailure extends Schema.TaggedError<
  AttachmentHttpFailure,
  {
    readonly brand: unique symbol;
  }
>()('AttachmentHttpFailure', {
  isRetryable: Schema.Boolean,
  status: Schema.Int,
}) {}

/**
 * The attachment exceeds the upload limit.
 */
export class AttachmentTooLarge extends Schema.TaggedError<
  AttachmentTooLarge,
  {
    readonly brand: unique symbol;
  }
>()('AttachmentTooLarge', {}) {}

/**
 * The attachment is in no image format the codec library reads.
 */
export class AttachmentFormatUnsupported extends Schema.TaggedError<
  AttachmentFormatUnsupported,
  {
    readonly brand: unique symbol;
  }
>()('AttachmentFormatUnsupported', {}) {}

/**
 * The attachment does not decode completely as an image.
 */
export class AttachmentImageInvalid extends Schema.TaggedError<
  AttachmentImageInvalid,
  {
    readonly brand: unique symbol;
  }
>()('AttachmentImageInvalid', {}) {}

/**
 * The attachment could not be validated in time because Studio was validating other images; retrying may succeed.
 */
export class AttachmentValidationBusy extends Schema.TaggedError<
  AttachmentValidationBusy,
  {
    readonly brand: unique symbol;
  }
>()('AttachmentValidationBusy', {}) {}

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
  AttachmentValidationBusy,
]).pipe(Schema.toTaggedUnion('_tag'));

/**
 * Every reason an attachment can fail for.
 */
export type AttachmentReason = typeof AttachmentReasonSchema.Type;

/**
 * A chat attachment could not be downloaded or validated, for one of the attachment reasons.
 */
export class AttachmentError extends Schema.TaggedError<
  AttachmentError,
  {
    readonly brand: unique symbol;
  }
>()('AttachmentError', {
  ...FAILURE_FIELDS,
  reason: AttachmentReasonSchema,
}) {}
