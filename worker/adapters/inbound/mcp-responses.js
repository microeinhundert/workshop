export function toolResponse(name, data) {
  const chunk = name === 'compose_result_chunk';
  const summary = {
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
  const content = [{ type: 'text', text: JSON.stringify(summary) }];
  if (name === 'compose_read') {
    for (const image of Object.values(data.images || {}))
      content.push({ type: 'image', data: image.data, mimeType: image.mime });
  }
  if (name === 'compose_result' && data.result)
    content.push({
      type: 'resource_link',
      uri: data.result.view_url,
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

export function attachmentStarted(file) {
  console.info(
    JSON.stringify({
      event: 'compose_attachment_started',
      has_file_input: !!file && typeof file === 'object',
      has_file_id: typeof file?.file_id === 'string' && !!file.file_id,
      has_download_url: typeof file?.download_url === 'string' && !!file.download_url,
    }),
  );
}

export function toolFailure(name, error) {
  if (name === 'compose_attach_image') {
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
