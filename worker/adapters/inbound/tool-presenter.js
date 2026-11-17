import { previewImageUrl } from '../../shared/preview-images.js';
import { encodeBase64 } from '../../shared/encoding.js';

function generationLinks(item, origin, draftId, view = 'gallery') {
  const id = item.request_id;
  const ready =
    item.kind === 'bulk' ? item.cover_request_id : item.status === 'Ready' ? id : null;
  return {
    ...item,
    draft_id: draftId,
    ...(item.kind === 'bulk'
      ? { view_url: `${origin}/batches/${draftId}/${id}` }
      : item.status === 'Ready' && view === 'gallery'
        ? { view_url: `${origin}/results/${draftId}/${id}` }
        : {}),
    ...(ready
      ? {
          image_url: previewImageUrl(
            `${origin}/image/${draftId}/${ready}`,
            view === 'gallery' ? 480 : 960,
            view,
          ),
        }
      : {}),
  };
}

/** Binary and URL serialization belongs to the transport, not the use cases. */
export async function present(data, origin) {
  const output = { ...data };
  // The exact submitted prompt is stored for private detail pages, not repeated in tool responses.
  delete output.submitted_prompt;
  if ('connected' in output && output.drafts) {
    output.setup_url = origin + '/connect';
    output.gallery_url = origin + '/generations';
  }
  if (output.generations)
    output.generations = output.generations.map((item) =>
      generationLinks(item, origin, item.draft_id || output.draft_id),
    );
  if (output.kind === 'bulk') {
    output.view_url = `${origin}/batches/${output.draft_id}/${output.request_id}`;
    if (output.items)
      output.items = output.items.map((item) => ({
        ...generationLinks(item, origin, item.draft_id, 'detail'),
        ...(item.status === 'Ready'
          ? { download_url: `${origin}/download/${item.draft_id}/${item.request_id}` }
          : {}),
      }));
  }
  if (output.result)
    output.result = {
      ...output.result,
      view_url: origin + '/results/' + output.draft_id + '/' + output.id,
      download_url: origin + '/download/' + output.draft_id + '/' + output.id,
    };
  if (output.images) {
    output.images = Object.fromEntries(
      await Promise.all(
        Object.entries(output.images).map(async ([role, { asset, ...reference }]) => [
          role,
          { ...reference, data: encodeBase64(await asset.readBytes()) },
        ]),
      ),
    );
  }
  if (output.bytes) {
    output.data = encodeBase64(output.bytes);
    delete output.bytes;
  }
  return output;
}
