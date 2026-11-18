import { Effect, Struct } from 'effect';

import type { GenerationCard, GroupItem, StudioData, TransportImage } from '@/app/transport-data';
import { encodeBase64 } from '@/shared/lib/encoding';
import { previewImageUrl } from '@/shared/lib/preview-images';
import { OperationError } from '@/shared/model/errors';

const DETAIL_PREVIEW_WIDTH = 960;

const GALLERY_PREVIEW_WIDTH = 480;

const previewWidth = (view: string) => {
  if (view === 'gallery') {
    return GALLERY_PREVIEW_WIDTH;
  }
  return DETAIL_PREVIEW_WIDTH;
};

const cardViewUrl = (item: GenerationCard, origin: string, draftId: string, view: string) => {
  if (item.kind === 'bulk') {
    return { view_url: `${origin}/batches/${draftId}/${item.request_id}` };
  }
  if (item.status === 'Ready' && view === 'gallery') {
    return { view_url: `${origin}/results/${draftId}/${item.request_id}` };
  }
  return {};
};

const coverRequestId = (item: GenerationCard) => {
  if (item.kind === 'bulk') {
    return item.cover_request_id ?? null;
  }
  if (item.status === 'Ready') {
    return item.request_id;
  }
  return null;
};

const cardImageUrl = (item: GenerationCard, origin: string, draftId: string, view: string) => {
  const coverId = coverRequestId(item);
  if (coverId === null || coverId === '') {
    return {};
  }
  return { image_url: previewImageUrl(`${origin}/image/${draftId}/${coverId}`, previewWidth(view), view) };
};

const generationLinks = (item: GenerationCard, origin: string, draftId: string, view = 'gallery') => {
  return {
    ...item,
    draft_id: draftId,
    ...cardViewUrl(item, origin, draftId, view),
    ...cardImageUrl(item, origin, draftId, view),
  };
};

const groupItemLinks = (item: GroupItem, origin: string) => {
  return {
    ...generationLinks(item, origin, item.draft_id, 'detail'),
    error: item.error,
    index: item.index,
    ...(item.status === 'Ready' ? { download_url: `${origin}/download/${item.draft_id}/${item.request_id}` } : {}),
  };
};

const cardDraftId = (item: GenerationCard, data: StudioData) => {
  if (item.draft_id !== undefined && item.draft_id !== '') {
    return item.draft_id;
  }
  return data.draft_id ?? '';
};

const withDirectoryLinks = (data: StudioData, origin: string): StudioData => {
  if (!('connected' in data) || data.drafts === undefined) {
    return data;
  }
  return { ...data, gallery_url: `${origin}/generations`, setup_url: `${origin}/connect` };
};

const withGenerationLinks = (data: StudioData, origin: string): StudioData => {
  if (data.generations === undefined) {
    return data;
  }
  const generations = data.generations.map((item) => {
    return generationLinks(item, origin, cardDraftId(item, data));
  });
  return { ...data, generations };
};

const withGroupLinks = (data: StudioData, origin: string): StudioData => {
  if (data.kind !== 'bulk') {
    return data;
  }
  const linked = { ...data, view_url: `${origin}/batches/${data.draft_id ?? ''}/${data.request_id ?? ''}` };
  if (linked.items === undefined) {
    return linked;
  }
  const items = linked.items.map((item) => {
    return groupItemLinks(item, origin);
  });
  return { ...linked, items };
};

const withResultLinks = (data: StudioData, origin: string): StudioData => {
  if (data.result === undefined) {
    return data;
  }
  const resultPath = `${data.draft_id ?? ''}/${data.id ?? ''}`;
  return {
    ...data,
    result: { ...data.result, download_url: `${origin}/download/${resultPath}`, view_url: `${origin}/results/${resultPath}` },
  };
};

const encodeImage = Effect.fnUntraced(function* (role: string, image: TransportImage) {
  const { asset, ...reference } = image;
  if (asset === undefined) {
    return yield* Effect.fail(new OperationError('Saved reference bytes are unavailable'));
  }
  const bytes = yield* asset.readBytes();
  return [role, { ...reference, data: encodeBase64(bytes) }] as const;
});

const withEncodedImages = Effect.fnUntraced(function* (data: StudioData) {
  if (data.images === undefined) {
    return data;
  }
  const images = yield* Effect.forEach(
    Object.entries(data.images),
    ([role, image]) => {
      return encodeImage(role, image);
    },
    { concurrency: 1 },
  );
  return { ...data, images: Object.fromEntries(images) };
});

const withEncodedBytes = (data: StudioData): StudioData => {
  if (data.bytes === undefined) {
    return data;
  }
  const { bytes, ...rest } = data;
  return { ...rest, data: encodeBase64(bytes) };
};

/** Adds absolute Studio links and encodes binary payloads for the inbound transports. */
export const present = Effect.fn('Transport.present')(function* (data: StudioData, origin: string) {
  const linked = withResultLinks(withGroupLinks(withGenerationLinks(withDirectoryLinks(Struct.omit(data, ['submitted_prompt']), origin), origin), origin), origin);
  const withImages = yield* withEncodedImages(linked);
  return withEncodedBytes(withImages);
});
