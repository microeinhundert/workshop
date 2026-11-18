import { Schema } from 'effect';
import type { StudioData } from '../../application/transport-data.ts';
import type { StudioFailure } from '../../application/errors.ts';
import type { InboundFailure } from './errors.ts';
import { UnknownRecord } from '../../domain/schemas.ts';
export type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mimeType: string }
  | {
      type: 'resource_link';
      uri: string;
      name: string;
      mimeType: string;
      description: string;
    };
export function toolResponse(name: string, data: StudioData) {
  const chunk = name === 'compose_result_chunk';
  const summary: StudioData = {
    ...data,
    ...(data.kind === 'bulk' ? { prompt_details: undefined } : {}),
    images: data.images
      ? Object.fromEntries(
          Object.entries(data.images).map(([role, image]) => [
            role,
            { ...image, data: undefined },
          ]),
        )
      : undefined,
    polling_url: undefined,
    ...(chunk ? { data: undefined } : {}),
  };
  const content: ContentBlock[] = [{ type: 'text', text: JSON.stringify(summary) }];
  if (name === 'compose_read')
    for (const image of Object.values(data.images || {}))
      content.push({ type: 'image', data: image.data!, mimeType: image.mime! });
  if (name === 'compose_result' && data.result)
    content.push({
      type: 'resource_link',
      uri: data.result.view_url!,
      name: 'flux-composition',
      mimeType: 'text/html',
      description:
        'Open the private Studio detail page to preview and download the completed image.',
    });
  if (data.kind === 'bulk' && data.view_url && !data.deleted)
    content.push({
      type: 'resource_link',
      uri: data.view_url,
      name: 'flux-generation-group',
      mimeType: 'text/html',
      description:
        'Open this private generation group to preview and download each original image.',
    });
  const result = {
    content,
    structuredContent: chunk ? { ...data, polling_url: undefined } : summary,
  };
  console.info(
    JSON.stringify({
      event: 'compose_tool_completed',
      tool: name,
      status: data.status || 'ok',
      response_bytes: JSON.stringify(result).length,
      result_bytes: data.result?.size_bytes || null,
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
      has_file_input: !!file && typeof file === 'object',
      has_file_id: typeof value.file_id === 'string' && !!value.file_id,
      has_download_url: typeof value.download_url === 'string' && !!value.download_url,
    }),
  );
}
export function toolFailure(name: string, error: StudioFailure | InboundFailure) {
  if (name === 'compose_attach_image') {
    const code = /^ATTACHMENT_[A-Z_]+$/.test(error.code || '')
      ? error.code!
      : 'ATTACHMENT_DRAFT_OR_IMAGE_INVALID';
    const diagnostic = error.urlRejection
      ? { url_rejection: error.urlRejection, download_host: error.urlHost || null }
      : {};
    console.warn(
      JSON.stringify({
        event: 'compose_attachment_failed',
        code,
        stage: error.stage || 'draft_or_image_validation',
        http_status: error.httpStatus || null,
        ...diagnostic,
      }),
    );
    return {
      isError: true,
      content: [{ type: 'text', text: error.message }],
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
  return { isError: true, content: [{ type: 'text', text: error.message }] };
}
