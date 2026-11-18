import { Record, Result, Schema } from 'effect';

import type { InboundFailure } from '@/app/http/errors';
import type { StudioData } from '@/app/transport-data';
import type { StudioFailure } from '@/shared/model/errors';
import { UnknownRecord } from '@/shared/model/schemas';

const ATTACH_IMAGE_TOOL = 'compose_attach_image';

const ATTACHMENT_CODE_PATTERN = /^ATTACHMENT_[A-Z_]+$/u;

const DEFAULT_ATTACHMENT_CODE = 'ATTACHMENT_DRAFT_OR_IMAGE_INVALID';

const DEFAULT_ATTACHMENT_STAGE = 'draft_or_image_validation';

const READ_TOOL = 'compose_read';

const RESULT_CHUNK_TOOL = 'compose_result_chunk';

const RESULT_TOOL = 'compose_result';

export type ContentBlock = { data?: string; mimeType?: string; type: 'image' } | { description: string; mimeType: string; name: string; type: 'resource_link'; uri: string } | { text: string; type: 'text' };

type ToolError = InboundFailure | StudioFailure;

const isNonEmptyString = (value: unknown): value is string => {
  return typeof value === 'string' && value !== '';
};

const nonEmptyOr = <Fallback>(value: null | string | undefined, fallback: Fallback) => {
  if (isNonEmptyString(value)) {
    return value;
  }
  return fallback;
};

const positiveOrNull = (value: number | undefined) => {
  if (value === undefined || value === 0) {
    return null;
  }
  return value;
};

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

const imageBlocks = (name: string, data: StudioData): ContentBlock[] => {
  if (name !== READ_TOOL || data.images === undefined) {
    return [];
  }
  return Object.values(data.images).map((image) => {
    return { data: image.data, mimeType: image.mime, type: 'image' };
  });
};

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

/** Builds the MCP tool result: a JSON text summary plus inline images and resource links. */
export const toolResponse = (name: string, data: StudioData) => {
  const summary = summarize(name, data);
  const content: ContentBlock[] = [{ text: JSON.stringify(summary), type: 'text' }, ...imageBlocks(name, data), ...resultLink(name, data), ...groupLink(data)];
  return {
    content,
    structuredContent: name === RESULT_CHUNK_TOOL ? { ...data, polling_url: undefined } : summary,
  };
};

/** Structured log event for a completed tool call. */
export const toolCompletedEvent = (name: string, data: StudioData, response: ReturnType<typeof toolResponse>) => {
  return {
    event: 'compose_tool_completed',
    response_bytes: JSON.stringify(response).length,
    result_bytes: positiveOrNull(data.result?.size_bytes),
    status: nonEmptyOr(data.status, 'ok'),
    tool: name,
  };
};

/** Structured log event for the start of an attachment; it records only which inputs are present. */
export const attachmentStarted = (file: unknown) => {
  const fileReference = Result.getOrElse(Schema.decodeUnknownResult(UnknownRecord)(file), (): Record.ReadonlyRecord<string, unknown> => {
    return {};
  });
  return {
    event: 'compose_attachment_started',
    has_download_url: isNonEmptyString(fileReference.download_url),
    has_file_id: isNonEmptyString(fileReference.file_id),
    has_file_input: typeof file === 'object' && file !== null,
  };
};

const attachmentCode = (error: ToolError) => {
  const code = error.code ?? '';
  if (!ATTACHMENT_CODE_PATTERN.test(code)) {
    return DEFAULT_ATTACHMENT_CODE;
  }
  return code;
};

const urlDiagnostic = (error: ToolError) => {
  if (!isNonEmptyString(error.urlRejection)) {
    return {};
  }
  return { download_host: nonEmptyOr(error.urlHost, null), url_rejection: error.urlRejection };
};

/** Structured log event for a failed attachment, without URLs, payloads or secrets. */
export const attachmentFailedEvent = (error: ToolError) => {
  return {
    code: attachmentCode(error),
    event: 'compose_attachment_failed',
    http_status: positiveOrNull(error.httpStatus),
    stage: nonEmptyOr(error.stage, DEFAULT_ATTACHMENT_STAGE),
    ...urlDiagnostic(error),
  };
};

/** Builds the MCP error result; attachment failures also carry a machine-readable error code. */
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
        retryable: error.retryable === true,
        ...urlDiagnostic(error),
      },
    },
  };
};
