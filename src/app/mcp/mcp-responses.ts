import { Effect, Option, Predicate, type Record, Schema } from 'effect';
import { McpSchema } from 'effect/ai';

import type { InboundFailure } from '@/app/http/errors';
import { encodeJson } from '@/shared/lib/json-text';
import { isPresentText, textOr } from '@/shared/lib/text';
import { type AttachmentReason, AttachmentReasonSchema, OperationError, type StudioFailure } from '@/shared/model/errors';
import type { AttachmentFileInput } from '@/shared/model/schemas';

/**
 * The tool whose failures carry a machine-readable attachment error.
 */
const ATTACH_IMAGE_TOOL = 'compose_attach_image';

/**
 * Machine-readable code and failure stage the attachment tool reports for each attachment failure reason.
 */
const ATTACHMENT_DIAGNOSTICS: Record.ReadonlyRecord<AttachmentReason['_tag'], { readonly code: string; readonly stage: string }> = {
  AttachmentDownloadFailed: { code: 'ATTACHMENT_DOWNLOAD_FAILED', stage: 'download' },
  AttachmentFileInputMissing: { code: 'ATTACHMENT_FILE_INPUT_REQUIRED', stage: 'file_binding' },
  AttachmentFormatUnsupported: { code: 'ATTACHMENT_FORMAT_UNSUPPORTED', stage: 'image_validation' },
  AttachmentHttpFailure: { code: 'ATTACHMENT_HTTP_ERROR', stage: 'download' },
  AttachmentImageInvalid: { code: 'ATTACHMENT_IMAGE_INVALID', stage: 'image_validation' },
  AttachmentTooLarge: { code: 'ATTACHMENT_TOO_LARGE', stage: 'download' },
  AttachmentUrlInvalid: { code: 'ATTACHMENT_URL_INVALID', stage: 'file_binding' },
  AttachmentUrlRejected: { code: 'ATTACHMENT_URL_UNSUPPORTED', stage: 'file_binding' },
};

/**
 * Code reported for an attachment failure that has no specific attachment code.
 */
const DEFAULT_ATTACHMENT_CODE = 'ATTACHMENT_DRAFT_OR_IMAGE_INVALID';

/**
 * Stage reported for an attachment failure that did not record where it failed.
 */
const DEFAULT_ATTACHMENT_STAGE = 'draft_or_image_validation';

type ToolError = InboundFailure | StudioFailure;

/**
 * A byte count or status code for logging, with absent and zero values reported as null.
 */
const positiveOrNull = (value: Option.Option<number>) => {
  return Option.getOrNull(
    Option.filter(value, (number) => {
      return number !== 0;
    }),
  );
};

/**
 * The fields of a tool's structured content its completion log reports.
 */
const CompletionFieldsSchema = Schema.Struct({
  result: Schema.optionalKey(Schema.Struct({ size_bytes: Schema.optionalKey(Schema.Finite) })),
  status: Schema.optionalKey(Schema.String),
});

/**
 * Reads the logged fields of a tool's structured content; content without them logs as an `ok` status.
 */
const decodeCompletionFields = Schema.decodeUnknownOption(CompletionFieldsSchema);

/**
 * Encodes an MCP tool result for the JSON-RPC response.
 */
export const encodeToolResult = (result: McpSchema.CallToolResult) => {
  return Schema.encodeEffect(McpSchema.CallToolResult)(result).pipe(
    Effect.mapError((cause) => {
      return OperationError.make({ cause, message: 'Studio could not present the tool result' });
    }),
  );
};

/**
 * Structured log event for a completed tool call.
 */
export const toolCompletedEvent = Effect.fnUntraced(function* (name: string, result: McpSchema.CallToolResult, response: Effect.Success<ReturnType<typeof encodeToolResult>>) {
  const responseText = yield* encodeJson(response);

  const fields = Option.getOrElse(decodeCompletionFields(result.structuredContent), () => {
    return CompletionFieldsSchema.make({});
  });

  return {
    event: 'compose_tool_completed',
    response_bytes: responseText.length,
    result_bytes: positiveOrNull(Option.fromNullishOr(fields.result?.size_bytes)),
    status: textOr(fields.status, 'ok'),
    tool: name,
  };
});

/**
 * Whether the attachment input is an object carrying a non-empty text field of the given name.
 */
const hasFileField = (file: AttachmentFileInput, field: 'download_url' | 'file_id') => {
  return Predicate.hasProperty(file, field) && isPresentText(file[field]);
};

/**
 * Structured log event for the start of an attachment; it records only which inputs are present.
 */
export const attachmentStarted = (file: AttachmentFileInput) => {
  return {
    event: 'compose_attachment_started',
    has_download_url: hasFileField(file, 'download_url'),
    has_file_id: hasFileField(file, 'file_id'),
    has_file_input: Predicate.isObjectOrArray(file),
  };
};

/**
 * The reason of an attachment failure, whose diagnostics are the only ones the attachment tool reports.
 */
const attachmentReason = (error: ToolError): Option.Option<AttachmentReason> => {
  if (!Predicate.isTagged(error, 'AttachmentError')) {
    return Option.none();
  }

  return Option.some(error.reason);
};

/**
 * The attachment code of a failure, or the default code for failures that are not attachment failures.
 */
const attachmentCode = (error: ToolError) => {
  return Option.match(attachmentReason(error), {
    onNone: () => {
      return DEFAULT_ATTACHMENT_CODE;
    },
    onSome: (reason) => {
      return ATTACHMENT_DIAGNOSTICS[reason._tag].code;
    },
  });
};

/**
 * Where an attachment failed, or the default stage for failures that are not attachment failures.
 */
const attachmentStage = (error: ToolError) => {
  return Option.match(attachmentReason(error), {
    onNone: () => {
      return DEFAULT_ATTACHMENT_STAGE;
    },
    onSome: (reason) => {
      return ATTACHMENT_DIAGNOSTICS[reason._tag].stage;
    },
  });
};

/**
 * Whether retrying the same file access may succeed: after a broken download, or after an HTTP failure that
 * was not a redirect.
 */
const isRetryable = (reason: AttachmentReason) => {
  if (AttachmentReasonSchema.guards.AttachmentHttpFailure(reason)) {
    return reason.isRetryable;
  }

  return AttachmentReasonSchema.guards.AttachmentDownloadFailed(reason);
};

/**
 * Host and rejection reason of a refused download URL, never the URL itself.
 */
const urlDiagnostic = (error: ToolError) => {
  const rejected = Option.filter(attachmentReason(error), AttachmentReasonSchema.guards.AttachmentUrlRejected);

  if (Option.isNone(rejected)) {
    return {};
  }

  return { download_host: rejected.value.host, url_rejection: rejected.value.rejection };
};

/**
 * The HTTP status a failed attachment download answered with, or null when there was none.
 */
const downloadStatus = (error: ToolError) => {
  return Option.filter(attachmentReason(error), AttachmentReasonSchema.guards.AttachmentHttpFailure).pipe(
    Option.map((reason) => {
      return reason.status;
    }),
    Option.getOrNull,
  );
};

/**
 * Structured log event for a failed attachment, without URLs, payloads or secrets.
 */
export const attachmentFailedEvent = (error: ToolError) => {
  return {
    code: attachmentCode(error),
    event: 'compose_attachment_failed',
    http_status: downloadStatus(error),
    stage: attachmentStage(error),
    ...urlDiagnostic(error),
  };
};

/**
 * Builds the MCP error result; attachment failures also carry a machine-readable error code.
 */
export const toolFailure = (name: string, error: ToolError) => {
  const content = [McpSchema.TextContent.make({ text: error.message })];

  if (name !== ATTACH_IMAGE_TOOL) {
    return McpSchema.CallToolResult.make({ content, isError: true });
  }

  return McpSchema.CallToolResult.make({
    content,
    isError: true,
    structuredContent: {
      error: {
        code: attachmentCode(error),
        message: error.message,
        retryable: Option.exists(attachmentReason(error), isRetryable),
        ...urlDiagnostic(error),
      },
    },
  });
};
