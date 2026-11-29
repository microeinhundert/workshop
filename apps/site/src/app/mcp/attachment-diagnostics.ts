import { LookupTable } from '@studio/effect-kit';
import { Effect, Function, Option, Predicate, Schema, Struct } from 'effect';
import { McpSchema } from 'effect/ai';

import type { AuthenticationError } from '#src/app/http/inbound-failures.ts';
import { isPresentText } from '#src/shared/lib/present-text.ts';
import { type AttachmentReason, AttachmentReasonSchema, AttachmentUrlRejected } from '#src/shared/model/attachment-failures.ts';
import type { AttachmentFileInput } from '#src/shared/model/images.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * Machine-readable code and failure stage the attachment tool reports for each attachment failure reason.
 */
const ATTACHMENT_DIAGNOSTICS = LookupTable.make({
  AttachmentDownloadFailed: {
    code: 'ATTACHMENT_DOWNLOAD_FAILED',
    stage: 'download',
  },
  AttachmentFileInputMissing: {
    code: 'ATTACHMENT_FILE_INPUT_REQUIRED',
    stage: 'file_binding',
  },
  AttachmentFormatUnsupported: {
    code: 'ATTACHMENT_FORMAT_UNSUPPORTED',
    stage: 'image_validation',
  },
  AttachmentHttpFailure: {
    code: 'ATTACHMENT_HTTP_ERROR',
    stage: 'download',
  },
  AttachmentImageInvalid: {
    code: 'ATTACHMENT_IMAGE_INVALID',
    stage: 'image_validation',
  },
  AttachmentTooLarge: {
    code: 'ATTACHMENT_TOO_LARGE',
    stage: 'download',
  },
  AttachmentUrlInvalid: {
    code: 'ATTACHMENT_URL_INVALID',
    stage: 'file_binding',
  },
  AttachmentUrlRejected: {
    code: 'ATTACHMENT_URL_UNSUPPORTED',
    stage: 'file_binding',
  },
  AttachmentValidationBusy: {
    code: 'ATTACHMENT_VALIDATION_BUSY',
    stage: 'image_validation',
  },
} satisfies {
  readonly [Key in AttachmentReason['_tag']]: {
    readonly code: string;
    readonly stage: string;
  };
});

/**
 * Code and stage reported for an attachment failure that has no specific attachment reason.
 */
const DEFAULT_DIAGNOSTIC = {
  code: 'ATTACHMENT_DRAFT_OR_IMAGE_INVALID',
  stage: 'draft_or_image_validation',
};

/**
 * A failure of the attachment tool.
 */
type AttachmentFailure = AuthenticationError | StudioFailure;

/**
 * The refused download URL, by its host and rejection reason as the rejection records them, never the URL itself.
 */
const UrlDiagnosticFields = {
  rejectedUrl: Schema.optionalKey(Schema.Struct(Struct.pick(AttachmentUrlRejected.fields, ['host', 'rejection']))),
};

/**
 * Log annotations of the start of an attachment; they record only which inputs are present.
 */
const AttachmentStartedLogSchema = Schema.Struct({
  hasDownloadUrl: Schema.Boolean,
  hasFileId: Schema.Boolean,
  hasFileInput: Schema.Boolean,
});

/**
 * Log annotations of a failed attachment, without URLs, payloads or secrets.
 */
const AttachmentFailedLogSchema = Schema.Struct({
  code: Schema.String,
  httpStatus: Schema.optionalKey(Schema.Int),
  stage: Schema.String,
  ...UrlDiagnosticFields,
});

/**
 * The structured content of a failed attachment: a machine-readable error the model can act on.
 */
export const AttachmentFailureContentSchema = Schema.Struct({
  error: Schema.Struct({
    code: Schema.String,
    message: Schema.String,
    retryable: Schema.Boolean,
    ...UrlDiagnosticFields,
  }),
});

/**
 * Whether the attachment input is an object carrying a non-empty text field of the given name.
 */
const hasFileField = (file: AttachmentFileInput, field: 'download_url' | 'file_id') => {
  return Predicate.hasProperty(file, field) && isPresentText(file[field]);
};

/**
 * The reason of an attachment failure, whose diagnostics are the only ones the attachment tool reports.
 */
const attachmentReason = (error: AttachmentFailure): Option.Option<AttachmentReason> => {
  if (!Predicate.isTagged(error, 'AttachmentError')) {
    return Option.none();
  }

  return Option.some(error.reason);
};

/**
 * The code and stage of a failure, or the defaults for failures that are not attachment failures.
 */
const diagnostic = (error: AttachmentFailure) => {
  return Option.match(attachmentReason(error), {
    onNone: Function.constant(DEFAULT_DIAGNOSTIC),
    onSome: (reason) => {
      return LookupTable.get(ATTACHMENT_DIAGNOSTICS, reason._tag);
    },
  });
};

/**
 * Whether retrying the same file access may succeed: after a broken download, after a validation that waited too
 * long for other image checks, or after an HTTP failure that was not a redirect.
 */
const isRetryable = (reason: AttachmentReason) => {
  if (AttachmentReasonSchema.guards.AttachmentHttpFailure(reason)) {
    return reason.isRetryable;
  }

  return AttachmentReasonSchema.guards.AttachmentDownloadFailed(reason) || AttachmentReasonSchema.guards.AttachmentValidationBusy(reason);
};

/**
 * Host and rejection reason of a refused download URL, never the URL itself.
 */
const urlDiagnostic = (error: AttachmentFailure) => {
  const rejected = Option.filter(attachmentReason(error), AttachmentReasonSchema.guards.AttachmentUrlRejected);

  return Option.match(rejected, {
    onNone: Function.constant({}),
    onSome: (reason) => {
      return {
        rejectedUrl: Struct.pick(reason, ['host', 'rejection']),
      };
    },
  });
};

/**
 * The HTTP status a failed attachment download answered with, absent when there was none.
 */
const downloadStatus = (error: AttachmentFailure) => {
  return Option.match(Option.filter(attachmentReason(error), AttachmentReasonSchema.guards.AttachmentHttpFailure), {
    onNone: Function.constant({}),
    onSome: (reason) => {
      return {
        httpStatus: reason.status,
      };
    },
  });
};

/**
 * Logs the start of an attachment with the shape of its file input, never its contents.
 */
export const logAttachmentStarted = (file: AttachmentFileInput) => {
  const annotations = AttachmentStartedLogSchema.make({
    hasDownloadUrl: hasFileField(file, 'download_url'),
    hasFileId: hasFileField(file, 'file_id'),
    hasFileInput: Predicate.isObjectOrArray(file),
  });

  return Effect.logInfo('compose_attachment_started').pipe(Effect.annotateLogs(annotations));
};

/**
 * Logs the failure of an attachment with its code, stage and download status.
 */
export const logAttachmentFailed = (error: AttachmentFailure) => {
  const { code, stage } = diagnostic(error);

  const annotations = AttachmentFailedLogSchema.make({
    code,
    stage,
    ...downloadStatus(error),
    ...urlDiagnostic(error),
  });

  return Effect.logWarning('compose_attachment_failed').pipe(Effect.annotateLogs(annotations));
};

/**
 * The MCP error result of a failed attachment, which also carries a machine-readable error code.
 */
export const attachmentFailureResult = (error: AttachmentFailure) => {
  const structuredContent = AttachmentFailureContentSchema.make({
    error: {
      code: diagnostic(error).code,
      message: error.message,
      retryable: Option.exists(attachmentReason(error), isRetryable),
      ...urlDiagnostic(error),
    },
  });

  return McpSchema.CallToolResult.make({
    content: [
      McpSchema.TextContent.make({
        text: error.message,
      }),
    ],
    isError: true,
    structuredContent,
  });
};
