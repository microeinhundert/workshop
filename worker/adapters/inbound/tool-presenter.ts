import { Effect } from 'effect';
import type { StudioData, GenerationCard } from '../../application/transport-data.ts';
import { OperationError } from '../../application/errors.ts';
import { previewImageUrl } from '../../shared/preview-images.ts';
import { encodeBase64 } from '../../shared/encoding.ts';
function generationLinks(
  item: GenerationCard,
  origin: string,
  draftId: string,
  view = 'gallery',
) {
  const id = item.request_id,
    ready =
      item.kind === 'bulk'
        ? item.cover_request_id
        : item.status === 'Ready'
          ? id
          : null;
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
export const present = Effect.fn('Transport.present')(function* (
  data: StudioData,
  origin: string,
) {
  const output: StudioData = { ...data };
  delete output.submitted_prompt;
  if ('connected' in output && output.drafts) {
    output.setup_url = origin + '/connect';
    output.gallery_url = origin + '/generations';
  }
  if (output.generations)
    output.generations = output.generations.map((item) =>
      generationLinks(item, origin, item.draft_id || output.draft_id!),
    );
  if (output.kind === 'bulk') {
    output.view_url = `${origin}/batches/${output.draft_id}/${output.request_id}`;
    if (output.items)
      output.items = output.items.map((item) => ({
        ...generationLinks(item, origin, item.draft_id, 'detail'),
        index: item.index,
        error: item.error,
        ...(item.status === 'Ready'
          ? { download_url: `${origin}/download/${item.draft_id}/${item.request_id}` }
          : {}),
      }));
  }
  if (output.result)
    output.result = {
      ...output.result,
      view_url: `${origin}/results/${output.draft_id}/${output.id}`,
      download_url: `${origin}/download/${output.draft_id}/${output.id}`,
    };
  if (output.images) {
    const images = yield* Effect.forEach(
      Object.entries(output.images),
      ([role, { asset, ...reference }]) =>
        Effect.gen(function* () {
          if (!asset)
            return yield* Effect.fail(
              new OperationError('Saved reference bytes are unavailable'),
            );
          return [
            role,
            { ...reference, data: encodeBase64(yield* asset.readBytes()) },
          ] as const;
        }),
      { concurrency: 1 },
    );
    output.images = Object.fromEntries(images);
  }
  if (output.bytes) {
    output.data = encodeBase64(output.bytes);
    delete output.bytes;
  }
  return output;
});
