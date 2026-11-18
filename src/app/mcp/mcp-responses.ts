import { Record, Result, Schema } from 'effect';

import type { InboundFailure } from '@/app/http/errors';
import type { StudioData } from '@/app/transport-data';
import type { AttachmentError, StudioFailure } from '@/shared/model/errors';
import { UnknownRecord } from '@/shared/model/schemas';

/**
 * The tool whose failures carry a machine-readable attachment error.
 */
const ATTACH_IMAGE_TOOL = 'compose_attach_image';

/**
 * Shape of the attachment error codes that may be shown to clients.
 */
const ATTACHMENT_CODE_PATTERN = /^ATTACHMENT_[A-Z_]+$/u;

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

export type ContentBlock = { data?: string; mimeType?: string; type: 'image' } | { description: string; mimeType: string; name: string; type: 'resource_link'; uri: string } | { text: string; type: 'text' };

type ToolError = InboundFailure | StudioFailure;

/**
 * Whether a value is a string with at least one character.
 */
const isNonEmptyString = (value: unknown): value is string => {
  return typeof value === 'string' && value !== '';
};

/**
 * The value when it is a non-empty string, otherwise the fallback.
 */
const nonEmptyOr = <Fallback>(value: null | string | undefined, fallback: Fallback) => {
  if (isNonEmptyString(value)) {
    return value;
  }
  return fallback;
};

/**
 * A byte count or status code for logging, with absent and zero values reported as null.
 */
const positiveOrNull = (value: number | undefined) => {
  if (value === undefined || value === 0) {
    return null;
  }
  return value;
};

/**
 * The text summary of tool data: inline image bytes, internal polling URLs, bulk prompts
 * and chunk data are dropped so the model sees a compact JSON payload.
 */
const summarize = (name: string, data: StudioData): StudioData => {
  return {
    ...data,
    ...(data.kind === 'bulk' ? { prompt_details: undefined } : {}),
    images: data.images
      ? Record.map(data.images, (image) => {
          return { ...image, data: undefined };
        })
      : undefined,
    polling_url: undefined,
    ...(name === RESULT_CHUNK_TOOL ? { data: undefined } : {}),
  };
};

/**
 * Inline image content for the draft read tool, so the model can see the saved references.
 */
const imageBlocks = (name: string, data: StudioData): ContentBlock[] => {
  if (name !== READ_TOOL || data.images === undefined) {
    return [];
  }
  return Object.values(data.images).map((image) => {
    return { data: image.data, mimeType: image.mime, type: 'image' };
  });
};

/**
 * A resource link to the private detail page of a finished result.
 */
const resultLink = (name: string, data: StudioData): ContentBlock[] => {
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
const groupLink = (data: StudioData): ContentBlock[] => {
  if (data.kind !== 'bulk' || !isNonEmptyString(data.view_url) || data.deleted === true) {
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
export const toolResponse = (name: string, data: StudioData) => {
  const summary = summarize(name, data);
  const content: ContentBlock[] = [{ text: JSON.stringify(summary), type: 'text' }, ...imageBlocks(name, data), ...resultLink(name, data), ...groupLink(data)];
  return {
    content,
    structuredContent: name === RESULT_CHUNK_TOOL ? { ...data, polling_url: undefined } : summary,
  };
};

/**
 * Structured log event for a completed tool call.
 */
export const toolCompletedEvent = (name: string, data: StudioData, response: ReturnType<typeof toolResponse>) => {
  return {
    event: 'compose_tool_completed',
    response_bytes: JSON.stringify(response).length,
    result_bytes: positiveOrNull(data.result?.size_bytes),
    status: nonEmptyOr(data.status, 'ok'),
    tool: name,
  };
};

/**
 * The fields of a native file reference, or no fields when the input is not an object.
 */
const fileReferenceFields = (file: unknown): Record.ReadonlyRecord<string, unknown> => {
  const decoded = Schema.decodeUnknownResult(UnknownRecord)(file);
  if (Result.isFailure(decoded)) {
    return {};
  }
  return decoded.success;
};

/**
 * Structured log event for the start of an attachment; it records only which inputs are present.
 */
export const attachmentStarted = (file: unknown) => {
  const fileReference = fileReferenceFields(file);
  return {
    event: 'compose_attachment_started',
    has_download_url: isNonEmptyString(fileReference.download_url),
    has_file_id: isNonEmptyString(fileReference.file_id),
    has_file_input: typeof file === 'object' && file !== null,
  };
};

/**
 * The failure as an attachment error, whose diagnostics are the only ones the attachment tool reports.
 */
const attachmentFailure = (error: ToolError): AttachmentError | undefined => {
  if (error._tag !== 'AttachmentError') {
    return undefined;
  }
  return error;
};

/**
 * The attachment code of a failure, replaced by the default when it is missing or not an attachment code.
 */
const attachmentCode = (error: ToolError) => {
  const code = attachmentFailure(error)?.code ?? '';
  if (!ATTACHMENT_CODE_PATTERN.test(code)) {
    return DEFAULT_ATTACHMENT_CODE;
  }
  return code;
};

/**
 * Host and rejection reason of a refused download URL, never the URL itself.
 */
const urlDiagnostic = (error: ToolError) => {
  const failure = attachmentFailure(error);
  if (failure === undefined || !isNonEmptyString(failure.urlRejection)) {
    return {};
  }
  return { download_host: nonEmptyOr(failure.urlHost, null), url_rejection: failure.urlRejection };
};

/**
 * Structured log event for a failed attachment, without URLs, payloads or secrets.
 */
export const attachmentFailedEvent = (error: ToolError) => {
  return {
    code: attachmentCode(error),
    event: 'compose_attachment_failed',
    http_status: positiveOrNull(attachmentFailure(error)?.httpStatus),
    stage: nonEmptyOr(attachmentFailure(error)?.stage, DEFAULT_ATTACHMENT_STAGE),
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
        retryable: attachmentFailure(error)?.retryable === true,
        ...urlDiagnostic(error),
      },
    },
  };
};
