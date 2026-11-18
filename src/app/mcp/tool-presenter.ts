import { Array, Effect, Option, Predicate, Record, Struct } from 'effect';

import type { GenerationCard, GroupItem, StudioData, TransportImage } from '@/app/transport-data';
import { encodeBase64 } from '@/shared/lib/encoding';
import { previewImageUrl } from '@/shared/lib/preview-images';
import { presentText, textOr } from '@/shared/lib/text';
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
 * Where a card is shown: the public origin, the draft that owns the card and the view it renders in.
 */
interface CardContext {
  readonly draftId: string;
  readonly origin: string;
  readonly view: string;
}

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
const cardViewUrl = (item: GenerationCard, { draftId, origin, view }: CardContext) => {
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
    return presentText(item.cover_request_id);
  }

  if (item.status === 'Ready') {
    return presentText(item.request_id);
  }

  return Option.none<string>();
};

/**
 * The preview image URL of a card, when it has a cover image.
 */
const cardImageUrl = (item: GenerationCard, { draftId, origin, view }: CardContext) => {
  const coverId = coverRequestId(item);

  if (Option.isNone(coverId)) {
    return {};
  }

  return { image_url: previewImageUrl(`${origin}/image/${draftId}/${coverId.value}`, previewWidth(view), view) };
};

/**
 * Adds the owning draft id and the absolute page and image links to a generation card.
 */
const generationLinks = (item: GenerationCard, context: CardContext) => {
  return {
    ...item,
    draft_id: context.draftId,
    ...cardViewUrl(item, context),
    ...cardImageUrl(item, context),
  };
};

/**
 * Adds detail-sized links to a group member, plus a download link once it is ready.
 */
const groupItemLinks = (item: GroupItem, origin: string) => {
  const linked = { ...generationLinks(item, { draftId: item.draft_id, origin, view: 'detail' }), error: item.error, index: item.index };

  if (item.status !== 'Ready') {
    return linked;
  }

  return { ...linked, download_url: `${origin}/download/${item.draft_id}/${item.request_id}` };
};

/**
 * The draft that owns a card, falling back to the draft of the enclosing response.
 */
const cardDraftId = (item: GenerationCard, data: StudioData) => {
  return textOr(item.draft_id, textOr(data.draft_id, ''));
};

/**
 * Adds the gallery and connection page links to the Studio overview.
 */
const withDirectoryLinks = (data: StudioData, origin: string): StudioData => {
  if (!Predicate.hasProperty(data, 'connected') || data.drafts === undefined) {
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
    generations: Array.map(data.generations, (item) => {
      return generationLinks(item, { draftId: cardDraftId(item, data), origin, view: 'gallery' });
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

  const linked = { ...data, view_url: `${origin}/batches/${textOr(data.draft_id, '')}/${textOr(data.request_id, '')}` };

  if (linked.items === undefined) {
    return linked;
  }

  return {
    ...linked,
    items: Array.map(linked.items, (item) => {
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

  const resultPath = `${textOr(data.draft_id, '')}/${textOr(data.id, '')}`;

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
    return yield* OperationError.make({ message: 'Saved reference bytes are unavailable' });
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
    Record.toEntries(data.images),
    ([role, image]) => {
      return encodeImage(role, image);
    },
    { concurrency: 1 },
  );

  return { ...data, images: Record.fromEntries(images) };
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
