import { requireSupportedResourceMethod } from './guards.js';
import { toolList } from './tool-contracts.js';
import { invokeTool, present } from './tool-router.js';

function toolResponse(name, data) {
  const chunk = name === 'compose_result_chunk';
  const summary = {
    ...data,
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
  const content = [{ type: 'text', text: JSON.stringify(summary) }];
  if (name === 'compose_read') {
    for (const image of Object.values(data.images || {}))
      content.push({ type: 'image', data: image.data, mimeType: image.mime });
  }
  if (name === 'compose_result' && data.result)
    content.push({
      type: 'resource_link',
      uri: data.result.fetch_url || data.result.download_url,
      name: 'flux-composition',
      mimeType: data.result.mime,
      size: data.result.size_bytes,
      description:
        'Completed FLUX image. Download and display it separately from status polling.',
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

export async function handleMcp(message, { service, origin }) {
  const { method, params = {} } = message;
  if (method === 'server/discover')
    return {
      resultType: 'complete',
      supportedVersions: ['2026-07-28'],
      capabilities: { tools: {} },
    };
  if (method === 'initialize')
    return {
      protocolVersion: params.protocolVersion || '2025-11-25',
      serverInfo: { name: 'flux-person-compose-studio', version: '1.0.0' },
      capabilities: { tools: {} },
    };
  if (method === 'tools/list') return { tools: toolList() };
  if (method === 'resources/list') return { resources: [] };
  requireSupportedResourceMethod(method);
  if (method !== 'tools/call') return undefined;
  if (params.name === 'compose_attach_image') {
    const file = params.arguments?.file;
    console.info(
      JSON.stringify({
        event: 'compose_attachment_started',
        has_file_input: !!file && typeof file === 'object',
        has_file_id: typeof file?.file_id === 'string' && !!file.file_id,
        has_download_url: typeof file?.download_url === 'string' && !!file.download_url,
      }),
    );
  }
  try {
    const data = await invokeTool(service(), params.name, params.arguments || {});
    return toolResponse(params.name, await present(data, origin));
  } catch (error) {
    if (params.name === 'compose_attach_image') {
      const code = /^ATTACHMENT_[A-Z_]+$/.test(error.code || '')
        ? error.code
        : 'ATTACHMENT_DRAFT_OR_IMAGE_INVALID';
      const urlDiagnostic = error.urlRejection
        ? { url_rejection: error.urlRejection, download_host: error.urlHost || null }
        : {};
      console.warn(
        JSON.stringify({
          event: 'compose_attachment_failed',
          code,
          stage: error.stage || 'draft_or_image_validation',
          http_status: error.httpStatus || null,
          ...urlDiagnostic,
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
            ...urlDiagnostic,
          },
        },
      };
    }
    return { isError: true, content: [{ type: 'text', text: error.message }] };
  }
}
