import { Array, Effect, Option, Record } from 'effect';

import type { Studio } from '@/app/studio-service';
import type { BulkGeneration } from '@/features/generations/model/bulk-generation';
import { previewImageUrl } from '@/shared/lib/preview-images';
import { presentText, textOr } from '@/shared/lib/text';
import type { StoredAsset } from '@/shared/model/ports';
import type { ImageReference } from '@/shared/model/schemas';
import { studioRoutes } from '@/shared/routes/studio-routes';

/**
 * Preview width linked from detail and group views.
 */
const DETAIL_PREVIEW_WIDTH = 960;

/**
 * Preview width linked from gallery cards, which render as small tiles.
 */
const GALLERY_PREVIEW_WIDTH = 480;

/**
 * What a facade operation succeeds with.
 */
type OperationResult<Name extends keyof Studio> = Effect.Success<ReturnType<Studio[Name]>>;

/**
 * Where a card is shown: the public origin, the draft that owns the card and the view it renders in.
 */
interface CardContext {
  readonly draftId: string;
  readonly origin: string;
  readonly view: 'detail' | 'gallery';
}

/**
 * The preview image link of a generation in a view, when it has an image.
 */
const previewLink = (coverId: Option.Option<string>, { draftId, origin, view }: CardContext) => {
  if (Option.isNone(coverId)) {
    return {};
  }

  const width = view === 'gallery' ? GALLERY_PREVIEW_WIDTH : DETAIL_PREVIEW_WIDTH;

  return { image_url: previewImageUrl(`${origin}${studioRoutes.files.image.href({ draftId, requestId: coverId.value })}`, width, view) };
};

/**
 * The image of a single generation: its own preview once it is ready.
 */
const readyImageId = (card: { readonly request_id: string; readonly status: string }) => {
  return Option.filter(presentText(card.request_id), () => {
    return card.status === 'Ready';
  });
};

/**
 * The page of a generation group.
 */
const groupUrl = (origin: string, draftId: string, requestId: string) => {
  return `${origin}${studioRoutes.pages.group.href({ draftId, requestId })}`;
};

/**
 * A group card with its group page and the preview of its cover image.
 */
const linkBulkCard = <Card extends ReturnType<BulkGeneration['summary']>>(card: Card, origin: string) => {
  const context: CardContext = { draftId: card.draft_id, origin, view: 'gallery' };

  return { ...card, view_url: groupUrl(origin, card.draft_id, card.request_id), ...previewLink(presentText(card.cover_request_id), context) };
};

/**
 * The result page of a finished gallery card.
 */
const resultPageLink = (card: { readonly request_id: string; readonly status: string }, { draftId, origin }: CardContext) => {
  if (card.status !== 'Ready') {
    return {};
  }

  return { view_url: `${origin}${studioRoutes.pages.result.href({ draftId, requestId: card.request_id })}` };
};

/**
 * A single generation's card with its owning draft, its result page and its preview once it is ready.
 */
const linkSingleCard = <Card extends { readonly request_id: string; readonly status: string }>(card: Card, context: CardContext) => {
  return { ...card, draft_id: context.draftId, ...resultPageLink(card, context), ...previewLink(readyImageId(card), context) };
};

/**
 * Adds the gallery and connection page links to the Studio overview.
 */
export const presentOverview = (overview: OperationResult<'status'>, origin: string) => {
  return Effect.succeed({ ...overview, gallery_url: `${origin}${studioRoutes.pages.generations.href()}`, setup_url: `${origin}${studioRoutes.pages.connection.href()}` });
};

/**
 * Links every card of the gallery.
 */
export const presentGallery = (page: OperationResult<'listGenerations'>, origin: string) => {
  const generations = Array.map(page.generations, (card) => {
    if ('kind' in card) {
      return linkBulkCard(card, origin);
    }

    return linkSingleCard(card, { draftId: card.draft_id, origin, view: 'gallery' });
  });

  return Effect.succeed({ ...page, generations });
};

/**
 * Links every entry of a draft's generation history.
 */
export const presentHistory = (page: OperationResult<'history'>, origin: string) => {
  const generations = Array.map(page.generations, (entry) => {
    if ('kind' in entry) {
      return linkBulkCard(entry, origin);
    }

    return linkSingleCard(entry, { draftId: page.draft_id, origin, view: 'gallery' });
  });

  return Effect.succeed({ ...page, generations });
};

/**
 * A group member with its detail-sized preview and its download once it is ready.
 */
const linkGroupItem = (item: ReturnType<BulkGeneration['items']>[number], origin: string) => {
  const linked = { ...item, ...previewLink(readyImageId(item), { draftId: item.draft_id, origin, view: 'detail' }) };

  if (item.status !== 'Ready') {
    return linked;
  }

  return { ...linked, download_url: `${origin}${studioRoutes.files.download.href({ draftId: item.draft_id, requestId: item.request_id })}` };
};

/**
 * Links a generation group to its page and links each of its members.
 */
export const presentGroup = (group: OperationResult<'bulkStatus'> | OperationResult<'pollBulk'>, origin: string) => {
  const items = Array.map(group.items, (item) => {
    return linkGroupItem(item, origin);
  });

  return Effect.succeed({ ...group, items, view_url: groupUrl(origin, group.draft_id, group.request_id) });
};

/**
 * Links a deleted generation group to the page it had.
 */
export const presentGroupDeletion = (deletion: OperationResult<'deleteBulk'>, origin: string) => {
  return Effect.succeed({ ...deletion, view_url: groupUrl(origin, deletion.draft_id, deletion.request_id) });
};

/**
 * A finished result's stored image with its download and detail page links.
 */
const linkStoredImage = (stored: OperationResult<'result'>, origin: string) => {
  const params = { draftId: stored.draft_id, requestId: stored.id };

  return { ...stored.result, download_url: `${origin}${studioRoutes.files.download.href(params)}`, view_url: `${origin}${studioRoutes.pages.result.href(params)}` };
};

/**
 * Adds the download and detail page links to a finished result.
 */
export const presentStoredResult = (stored: OperationResult<'result'>, origin: string) => {
  return Effect.succeed({ ...stored, result: linkStoredImage(stored, origin) });
};

/**
 * Links the stored result of a poll that found the generation ready; progress passes unchanged.
 */
export const presentPoll = (outcome: OperationResult<'waitForGeneration'>, origin: string) => {
  return Effect.sync(() => {
    if ('result' in outcome) {
      return { ...outcome, result: linkStoredImage(outcome, origin) };
    }

    return outcome;
  });
};

/**
 * The details of a finished generation that its result page shows.
 */
export const presentResultInfo = (preview: OperationResult<'preview'>) => {
  return Effect.succeed({
    draft_id: preview.draft_id,
    mime: preview.result.mime,
    prompt: preview.prompt_details,
    request_id: preview.id,
    size_bytes: preview.result.size_bytes,
    ...preview.image_dimensions,
  });
};

/**
 * Reads a saved reference image and attaches its bytes under its slot.
 */
const loadImage = Effect.fnUntraced(function* ([slot, { asset, ...reference }]: readonly [string, ImageReference & { readonly asset: StoredAsset }]) {
  const bytes = yield* asset.readBytes;

  return [slot, { ...reference, data: bytes, mime: textOr(reference.mime, asset.mime) }] as const;
});

/**
 * Attaches the bytes of every reference image of a read draft, one at a time to bound memory use.
 */
export const presentDraftImages = Effect.fnUntraced(function* (draft: OperationResult<'read'>) {
  const images = yield* Effect.forEach(Record.toEntries(draft.images), loadImage, { concurrency: 1 });

  return { ...draft, images: Record.fromEntries(images) };
});
