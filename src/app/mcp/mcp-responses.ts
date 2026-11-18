import { Option, pipe, Predicate, Record } from 'effect';

import type { InboundFailure } from '@/app/http/errors';
import type { StudioData } from '@/app/transport-data';
import { encodeJson } from '@/shared/lib/json-text';
import { isPresentText, presentText, textOr } from '@/shared/lib/text';
import type { AttachmentError, StudioFailure } from '@/shared/model/errors';
import type { AttachmentFileInput } from '@/shared/model/types';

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
 * The text summary of tool data: inline image bytes, internal polling URLs, bulk prompts
 * and chunk data are dropped so the model sees a compact JSON payload.
 */
const summarize = (name: string, data: StudioData): StudioData => {
  const summary: StudioData = { ...data, polling_url: undefined };

  if (data.images !== undefined) {
    summary.images = withoutImageData(data.images);
  }

  if (data.kind === 'bulk') {
    summary.prompt_details = undefined;
  }

  if (name === RESULT_CHUNK_TOOL) {
    summary.data = undefined;
  }

  return summary;
};

/**
 * Inline image content for the draft read tool, so the model can see the saved references.
 */
const imageBlocks = (name: string, data: StudioData): ContentBlock[] => {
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
export const toolResponse = (name: string, data: StudioData) => {
  const summary = summarize(name, data);
  const content: ContentBlock[] = [{ text: encodeJson(summary), type: 'text' }, ...imageBlocks(name, data), ...resultLink(name, data), ...groupLink(data)];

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
    response_bytes: encodeJson(response).length,
    result_bytes: positiveOrNull(Option.fromNullishOr(data.result?.size_bytes)),
    status: textOr(data.status, 'ok'),
    tool: name,
  };
};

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
 * The failure as an attachment error, whose diagnostics are the only ones the attachment tool reports.
 */
const attachmentFailure = (error: ToolError): Option.Option<AttachmentError> => {
  if (!Predicate.isTagged(error, 'AttachmentError')) {
    return Option.none();
  }

  return Option.some(error);
};

/**
 * The attachment code of a failure, replaced by the default when it is missing or not an attachment code.
 */
const attachmentCode = (error: ToolError) => {
  return pipe(
    attachmentFailure(error),
    Option.map((failure) => {
      return failure.code;
    }),
    Option.filter((code) => {
      return ATTACHMENT_CODE_PATTERN.test(code);
    }),
    Option.getOrElse(() => {
      return DEFAULT_ATTACHMENT_CODE;
    }),
  );
};

/**
 * Host and rejection reason of a refused download URL, never the URL itself.
 */
const urlDiagnostic = (error: ToolError) => {
  const failure = attachmentFailure(error);

  const rejection = Option.flatMap(failure, (value) => {
    return presentText(value.urlRejection);
  });

  if (Option.isNone(failure) || Option.isNone(rejection)) {
    return {};
  }

  return { download_host: textOr(failure.value.urlHost, null), url_rejection: rejection.value };
};

/**
 * Structured log event for a failed attachment, without URLs, payloads or secrets.
 */
export const attachmentFailedEvent = (error: ToolError) => {
  const failure = attachmentFailure(error);

  const httpStatus = Option.flatMap(failure, (value) => {
    return Option.fromNullishOr(value.httpStatus);
  });

  const stage = Option.flatMap(failure, (value) => {
    return presentText(value.stage);
  });

  return {
    code: attachmentCode(error),
    event: 'compose_attachment_failed',
    http_status: positiveOrNull(httpStatus),
    stage: Option.getOrElse(stage, () => {
      return DEFAULT_ATTACHMENT_STAGE;
    }),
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
        retryable: Option.exists(attachmentFailure(error), (failure) => {
          return failure.retryable;
        }),
        ...urlDiagnostic(error),
      },
    },
  };
};
