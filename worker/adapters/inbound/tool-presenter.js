import { previewImageUrl } from '../../shared/preview-images.js';
import { encodeBase64 } from '../../shared/encoding.js';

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
    output.generations = output.generations.map((item) => {
      const draftId = item.draft_id || output.draft_id;
      return {
        ...item,
        draft_id: draftId,
        ...(item.status === 'Ready'
          ? {
              view_url: `${origin}/results/${draftId}/${item.request_id}`,
              image_url: previewImageUrl(
                `${origin}/image/${draftId}/${item.request_id}`,
                480,
                'gallery',
              ),
            }
          : {}),
      };
    });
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
