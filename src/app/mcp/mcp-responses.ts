import { Effect, Option, Predicate, Record } from 'effect';

import type { InboundFailure } from '@/app/http/errors';
import type { StudioData } from '@/app/transport-data';
import { encodeJson } from '@/shared/lib/json-text';
import { isPresentText, textOr } from '@/shared/lib/text';
import { type AttachmentReason, AttachmentReasonSchema, type StudioFailure } from '@/shared/model/errors';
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

/**
 * The draft read tool, whose response inlines the draft's reference images.
 */
const READ_TOOL = 'compose_read';

/**
 * The chunked download tool, whose base64 data is kept out of the text summary.
 */
const RESULT_CHUNK_TOOL = 'compose_result_chunk';

/**
 * The result tool, whose response links to the private detail page.
 */
const RESULT_TOOL = 'compose_result';

export type ContentBlock =
  | { readonly data?: string; readonly mimeType?: string; readonly type: 'image' }
  | { readonly description: string; readonly mimeType: string; readonly name: string; readonly type: 'resource_link'; readonly uri: string }
  | { readonly text: string; readonly type: 'text' };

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
 * Reference images without their inline bytes, which the text summary never repeats.
 */
const withoutImageData = (images: NonNullable<StudioData['images']>) => {
  return Record.map(images, (image) => {
    return { ...image, data: undefined };
  });
};

/**
 * A summary field: the original value, or nothing when the summary drops it.
 */
const unlessDropped = <Value>(dropped: boolean, value: Value) => {
  return Option.getOrUndefined(
    Option.liftPredicate(value, () => {
      return !dropped;
    }),
  );
};

/**
 * The text summary of tool data: inline image bytes, internal polling URLs, bulk prompts
 * and chunk data are dropped so the model sees a compact JSON payload.
 */
const summarize = (name: string, data: StudioData): StudioData => {
  return {
    ...data,
    data: unlessDropped(name === RESULT_CHUNK_TOOL, data.data),
    images: Option.getOrUndefined(Option.map(Option.fromUndefinedOr(data.images), withoutImageData)),
    polling_url: undefined,
    prompt_details: unlessDropped(data.kind === 'bulk', data.prompt_details),
  };
};

/**
 * Inline image content for the draft read tool, so the model can see the saved references.
 */
const imageBlocks = (name: string, data: StudioData): readonly ContentBlock[] => {
  if (name !== READ_TOOL || data.images === undefined) {
    return [];
  }

  return Record.collect(data.images, (_role, image): ContentBlock => {
    return { data: image.data, mimeType: image.mime, type: 'image' };
  });
};

/**
 * A resource link to the private detail page of a finished result.
 */
const resultLink = (name: string, data: StudioData): readonly ContentBlock[] => {
  if (name !== RESULT_TOOL || data.result?.view_url === undefined) {
    return [];
  }

  return [
    {
      description: 'Open the private Studio detail page to preview and download the completed image.',
      mimeType: 'text/html',
      name: 'flux-composition',
      type: 'resource_link',
      uri: data.result.view_url,
    },
  ];
};

/**
 * A resource link to the private page of a generation group that still exists.
 */
const groupLink = (data: StudioData): readonly ContentBlock[] => {
  if (data.kind !== 'bulk' || !isPresentText(data.view_url) || data.deleted === true) {
    return [];
  }

  return [
    {
      description: 'Open this private generation group to preview and download each original image.',
      mimeType: 'text/html',
      name: 'flux-generation-group',
      type: 'resource_link',
      uri: data.view_url,
    },
  ];
};

/**
 * Builds the MCP tool result: a JSON text summary plus inline images and resource links.
 */
export const toolResponse = Effect.fnUntraced(function* (name: string, data: StudioData) {
  const summary = summarize(name, data);
  const text = yield* encodeJson(summary);
  const content: readonly ContentBlock[] = [{ text, type: 'text' }, ...imageBlocks(name, data), ...resultLink(name, data), ...groupLink(data)];

  return {
    content,
    structuredContent: name === RESULT_CHUNK_TOOL ? { ...data, polling_url: undefined } : summary,
  };
});

/**
 * Structured log event for a completed tool call.
 */
export const toolCompletedEvent = Effect.fnUntraced(function* (name: string, data: StudioData, response: Effect.Success<ReturnType<typeof toolResponse>>) {
  const responseText = yield* encodeJson(response);

  return {
    event: 'compose_tool_completed',
    response_bytes: responseText.length,
    result_bytes: positiveOrNull(Option.fromNullishOr(data.result?.size_bytes)),
    status: textOr(data.status, 'ok'),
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
  const content = [{ text: error.message, type: 'text' }];

  if (name !== ATTACH_IMAGE_TOOL) {
    return { content, isError: true };
  }

  return {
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
  };
};
