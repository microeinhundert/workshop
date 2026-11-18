import { Schema } from 'effect';

import type { InboundFailure } from '@/app/http/errors';
import type { StudioData } from '@/app/transport-data';
import type { StudioFailure } from '@/shared/model/errors';
import { UnknownRecord } from '@/shared/model/schemas';

export type ContentBlock =
  | { type: 'image'; data: string; mimeType: string }
  | {
      type: 'resource_link';
      uri: string;
      name: string;
      mimeType: string;
      description: string;
    }
  | { type: 'text'; text: string };

export function toolResponse(name: string, data: StudioData) {
  const chunk = name === 'compose_result_chunk';
  const summary: StudioData = {
    ...data,
    ...(data.kind === 'bulk' ? { prompt_details: undefined } : {}),
    images: data.images
      ? Object.fromEntries(
          Object.entries(data.images).map(([role, image]) => {
            return [role, { ...image, data: undefined }];
          }),
        )
      : undefined,
    polling_url: undefined,
    ...(chunk ? { data: undefined } : {}),
  };
  const content: ContentBlock[] = [{ text: JSON.stringify(summary), type: 'text' }];
  if (name === 'compose_read') {
    for (const image of Object.values(data.images || {})) content.push({ type: 'image', data: image.data!, mimeType: image.mime! });
  }
  if (name === 'compose_result' && data.result) {
    content.push({
      type: 'resource_link',
      uri: data.result.view_url!,
      name: 'flux-composition',
      mimeType: 'text/html',
      description: 'Open the private Studio detail page to preview and download the completed image.',
    });
  }
  if (data.kind === 'bulk' && data.view_url && !data.deleted) {
    content.push({
      type: 'resource_link',
      uri: data.view_url,
      name: 'flux-generation-group',
      mimeType: 'text/html',
      description: 'Open this private generation group to preview and download each original image.',
    });
  }
  const result = {
    content,
    structuredContent: chunk ? { ...data, polling_url: undefined } : summary,
  };
  console.info(
    JSON.stringify({
      event: 'compose_tool_completed',
      response_bytes: JSON.stringify(result).length,
      result_bytes: data.result?.size_bytes || null,
      status: data.status || 'ok',
      tool: name,
    }),
  );
  return result;
}

export function attachmentStarted(file: unknown) {
  const decoded = Schema.decodeUnknownResult(UnknownRecord)(file);
  const value = decoded._tag === 'Success' ? decoded.success : {};
  console.info(
    JSON.stringify({
      event: 'compose_attachment_started',
      has_download_url: typeof value.download_url === 'string' && !!value.download_url,
      has_file_id: typeof value.file_id === 'string' && !!value.file_id,
      has_file_input: !!file && typeof file === 'object',
    }),
  );
}

export function toolFailure(name: string, error: InboundFailure | StudioFailure) {
  if (name === 'compose_attach_image') {
    const code = /^ATTACHMENT_[A-Z_]+$/.test(error.code || '') ? error.code! : 'ATTACHMENT_DRAFT_OR_IMAGE_INVALID';
    const diagnostic = error.urlRejection ? { download_host: error.urlHost || null, url_rejection: error.urlRejection } : {};
    console.warn(
      JSON.stringify({
        code,
        event: 'compose_attachment_failed',
        http_status: error.httpStatus || null,
        stage: error.stage || 'draft_or_image_validation',
        ...diagnostic,
      }),
    );
    return {
      content: [{ type: 'text', text: error.message }],
      isError: true,
      structuredContent: {
        error: {
          code,
          message: error.message,
          retryable: error.retryable === true,
          ...diagnostic,
        },
      },
    };
  }
  return { content: [{ type: 'text', text: error.message }], isError: true };
}
