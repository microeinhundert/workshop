import { Effect, Struct } from 'effect';

import type { GenerationCard, GroupItem, StudioData, TransportImage } from '@/app/transport-data';
import { encodeBase64 } from '@/shared/lib/encoding';
import { previewImageUrl } from '@/shared/lib/preview-images';
import { OperationError } from '@/shared/model/errors';

/**
 * Preview width linked from detail and group views.
 */
const DETAIL_PREVIEW_WIDTH = 960;

/**
 * Preview width linked from gallery cards, which render as small tiles.
 */
const GALLERY_PREVIEW_WIDTH = 480;

/**
 * The preview width that fits a view.
 */
const previewWidth = (view: string) => {
  if (view === 'gallery') {
    return GALLERY_PREVIEW_WIDTH;
  }

  return DETAIL_PREVIEW_WIDTH;
};

/**
 * The page a card opens: its group page for bulk cards, the result page for finished gallery
 * cards, and no link otherwise.
 */
const cardViewUrl = (item: GenerationCard, origin: string, draftId: string, view: string) => {
  if (item.kind === 'bulk') {
    return { view_url: `${origin}/batches/${draftId}/${item.request_id}` };
  }

  if (item.status === 'Ready' && view === 'gallery') {
    return { view_url: `${origin}/results/${draftId}/${item.request_id}` };
  }

  return {};
};

/**
 * The generation whose image represents a card: a group's cover, or the card itself once it is ready.
 */
const coverRequestId = (item: GenerationCard) => {
  if (item.kind === 'bulk') {
    return item.cover_request_id ?? null;
  }

  if (item.status === 'Ready') {
    return item.request_id;
  }

  return null;
};

/**
 * The preview image URL of a card, when it has a cover image.
 */
const cardImageUrl = (item: GenerationCard, origin: string, draftId: string, view: string) => {
  const coverId = coverRequestId(item);

  if (coverId === null || coverId === '') {
    return {};
  }

  return { image_url: previewImageUrl(`${origin}/image/${draftId}/${coverId}`, previewWidth(view), view) };
};

/**
 * Adds the owning draft id and the absolute page and image links to a generation card.
 */
const generationLinks = (item: GenerationCard, origin: string, draftId: string, view = 'gallery') => {
  return {
    ...item,
    draft_id: draftId,
    ...cardViewUrl(item, origin, draftId, view),
    ...cardImageUrl(item, origin, draftId, view),
  };
};

/**
 * Adds detail-sized links to a group member, plus a download link once it is ready.
 */
const groupItemLinks = (item: GroupItem, origin: string) => {
  return {
    ...generationLinks(item, origin, item.draft_id, 'detail'),
    error: item.error,
    index: item.index,
    ...(item.status === 'Ready' ? { download_url: `${origin}/download/${item.draft_id}/${item.request_id}` } : {}),
  };
};

/**
 * The draft that owns a card, falling back to the draft of the enclosing response.
 */
const cardDraftId = (item: GenerationCard, data: StudioData) => {
  if (item.draft_id !== undefined && item.draft_id !== '') {
    return item.draft_id;
  }

  return data.draft_id ?? '';
};

/**
 * Adds the gallery and connection page links to the Studio overview.
 */
const withDirectoryLinks = (data: StudioData, origin: string): StudioData => {
  if (!('connected' in data) || data.drafts === undefined) {
    return data;
  }

  return { ...data, gallery_url: `${origin}/generations`, setup_url: `${origin}/connect` };
};

/**
 * Links every card of a generation listing.
 */
const withGenerationLinks = (data: StudioData, origin: string): StudioData => {
  if (data.generations === undefined) {
    return data;
  }

  return {
    ...data,
    generations: data.generations.map((item) => {
      return generationLinks(item, origin, cardDraftId(item, data));
    }),
  };
};

/**
 * Links a generation group to its page and links each of its members.
 */
const withGroupLinks = (data: StudioData, origin: string): StudioData => {
  if (data.kind !== 'bulk') {
    return data;
  }

  const linked = { ...data, view_url: `${origin}/batches/${data.draft_id ?? ''}/${data.request_id ?? ''}` };

  if (linked.items === undefined) {
    return linked;
  }

  return {
    ...linked,
    items: linked.items.map((item) => {
      return groupItemLinks(item, origin);
    }),
  };
};

/**
 * Adds the download and detail page links to a finished result.
 */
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

/**
 * Reads a saved reference image and inlines its bytes as base64 under its role.
 */
const encodeImage = Effect.fnUntraced(function* (role: string, image: TransportImage) {
  const { asset, ...reference } = image;

  if (asset === undefined) {
    return yield* Effect.fail(new OperationError('Saved reference bytes are unavailable'));
  }

  const bytes = yield* asset.readBytes();

  return [role, { ...reference, data: encodeBase64(bytes) }] as const;
});

/**
 * Inlines the bytes of every reference image, one at a time to bound memory use.
 */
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

/**
 * Replaces raw result bytes with their base64 encoding for JSON transports.
 */
const withEncodedBytes = (data: StudioData): StudioData => {
  if (data.bytes === undefined) {
    return data;
  }

  const { bytes, ...rest } = data;

  return { ...rest, data: encodeBase64(bytes) };
};

/**
 * Adds absolute Studio links and encodes binary payloads for the inbound transports.
 */
export const present = Effect.fn('Transport.present')(function* (data: StudioData, origin: string) {
  const linked = withResultLinks(withGroupLinks(withGenerationLinks(withDirectoryLinks(Struct.omit(data, ['submitted_prompt']), origin), origin), origin), origin);
  const withImages = yield* withEncodedImages(linked);

  return withEncodedBytes(withImages);
});
