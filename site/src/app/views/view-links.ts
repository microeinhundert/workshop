import { Array, Effect, Function, Option, Predicate, Record } from 'effect';

import type { Studio } from '@/app/studio-service';
import type { GenerationGroup } from '@/features/generations/model/generation-group';
import { isGenerationReady } from '@/features/generations/model/generation-status';
import { DETAIL_PREVIEW_WIDTH, GALLERY_PREVIEW_WIDTH, previewImageUrl } from '@/shared/lib/preview-images';
import { presentText, textOr } from '@/shared/lib/text';
import type { ImageReference } from '@/shared/model/images';
import type { StoredAsset } from '@/shared/model/stored-asset';
import { studioRoutes } from '@/shared/routes/studio-routes';

/**
 * What a facade operation succeeds with.
 */
type OperationResult<Name extends keyof Studio> = Effect.Success<ReturnType<Studio[Name]>>;

/**
 * A single generation's card: the generation it shows, owned by a draft, and its status.
 */
interface SingleCard {
  readonly draft_id: string;
  readonly request_id: string;
  readonly status: string;
}

/**
 * A generation group's card, as the gallery and the history list it.
 */
type GroupCard = ReturnType<GenerationGroup['summary']>;

/**
 * The draft and request ids of the generation a link points to, as the route map names them.
 */
type GenerationParams = Parameters<typeof studioRoutes.files.image.href>[0];

/**
 * Where a preview is shown: the public origin, the draft that owns the generation and the view it renders in.
 */
interface PreviewContext {
  readonly draftId: string;
  readonly origin: string;
  readonly view: 'detail' | 'gallery';
}

/**
 * The absolute URL of a Studio path on an origin.
 */
const absolute = (origin: string, path: string) => {
  return `${origin}${path}`;
};

/**
 * The stored image of a generation, which preview links size with query parameters.
 */
const imageUrl = (origin: string, params: GenerationParams) => {
  return absolute(origin, studioRoutes.files.image.href(params));
};

/**
 * The download of a finished generation's original image.
 */
const downloadUrl = (origin: string, params: GenerationParams) => {
  return absolute(origin, studioRoutes.files.download.href(params));
};

/**
 * The detail page of a finished generation.
 */
const resultPageUrl = (origin: string, params: GenerationParams) => {
  return absolute(origin, studioRoutes.pages.result.href(params));
};

/**
 * The preview image link of a generation in a view, when it has an image.
 */
const previewLink = (coverId: Option.Option<string>, { draftId, origin, view }: PreviewContext) => {
  const width = view === 'gallery' ? GALLERY_PREVIEW_WIDTH : DETAIL_PREVIEW_WIDTH;

  return Option.match(coverId, {
    onNone: Function.constant({}),
    onSome: (requestId) => {
      return { image_url: previewImageUrl(imageUrl(origin, { draftId, requestId }), width, view) };
    },
  });
};

/**
 * The generation whose image a card or member shows: its own, once it is ready.
 */
const readyImageId = (shown: { readonly request_id: string; readonly status: string }) => {
  return Option.filter(presentText(shown.request_id), () => {
    return isGenerationReady(shown.status);
  });
};

/**
 * The page of a generation group.
 */
const groupUrl = (origin: string, group: { readonly draft_id: string; readonly request_id: string }) => {
  return absolute(origin, studioRoutes.pages.group.href({ draftId: group.draft_id, requestId: group.request_id }));
};

/**
 * Whether a card shows a generation group rather than a single generation.
 */
const isGroupCard = (card: GroupCard | SingleCard): card is GroupCard => {
  return Predicate.hasProperty(card, 'kind');
};

/**
 * A group card with its group page and the preview of its cover image.
 */
const linkGroupCard = (card: GroupCard, origin: string) => {
  const context: PreviewContext = { draftId: card.draft_id, origin, view: 'gallery' };

  return { ...card, view_url: groupUrl(origin, card), ...previewLink(presentText(card.cover_request_id), context) };
};

/**
 * The result page of a finished single card.
 */
const resultPageLink = (card: SingleCard, origin: string) => {
  if (!isGenerationReady(card.status)) {
    return {};
  }

  return { view_url: resultPageUrl(origin, { draftId: card.draft_id, requestId: card.request_id }) };
};

/**
 * A single generation's card with its result page and its preview once it is ready.
 */
const linkSingleCard = <Card extends SingleCard>(card: Card, origin: string) => {
  return { ...card, ...resultPageLink(card, origin), ...previewLink(readyImageId(card), { draftId: card.draft_id, origin, view: 'gallery' }) };
};

/**
 * Adds the gallery and connection page links to the Studio overview.
 */
export const linkOverview = (overview: OperationResult<'status'>, origin: string) => {
  return { ...overview, gallery_url: absolute(origin, studioRoutes.pages.generations.href()), setup_url: absolute(origin, studioRoutes.pages.connection.href()) };
};

/**
 * Links every card of a list of generations, as the gallery and a draft's history show them.
 */
const linkCards = <Card extends SingleCard>(cards: readonly (Card | GroupCard)[], origin: string) => {
  return Array.map(cards, (card) => {
    if (isGroupCard(card)) {
      return linkGroupCard(card, origin);
    }

    return linkSingleCard(card, origin);
  });
};

/**
 * Links every card of a gallery page.
 */
export const linkGallery = (page: OperationResult<'listGenerations'>, origin: string) => {
  return { ...page, generations: linkCards(page.generations, origin) };
};

/**
 * Links every entry of a page of a draft's generation history.
 */
export const linkHistory = (page: OperationResult<'history'>, origin: string) => {
  return { ...page, generations: linkCards(page.generations, origin) };
};

/**
 * A group member with its detail-sized preview and its download once it is ready.
 */
const linkGroupItem = (item: ReturnType<GenerationGroup['items']>[number], origin: string) => {
  const linked = { ...item, ...previewLink(readyImageId(item), { draftId: item.draft_id, origin, view: 'detail' }) };

  if (!isGenerationReady(item.status)) {
    return linked;
  }

  return { ...linked, download_url: downloadUrl(origin, { draftId: item.draft_id, requestId: item.request_id }) };
};

/**
 * Links a generation group to its page and links each of its members.
 */
export const linkGroup = (group: OperationResult<'groupStatus'> | OperationResult<'pollGroup'>, origin: string) => {
  const items = Array.map(group.items, (item) => {
    return linkGroupItem(item, origin);
  });

  return { ...group, items, view_url: groupUrl(origin, group) };
};

/**
 * Links a deleted generation group to the page it had.
 */
export const linkGroupDeletion = (deletion: OperationResult<'deleteGroup'>, origin: string) => {
  return { ...deletion, view_url: groupUrl(origin, deletion) };
};

/**
 * A finished result's stored image with its download and detail page links.
 */
const linkStoredImage = (stored: OperationResult<'result'>, origin: string) => {
  const params = { draftId: stored.draft_id, requestId: stored.id };

  return { ...stored.result, download_url: downloadUrl(origin, params), view_url: resultPageUrl(origin, params) };
};

/**
 * Adds the download and detail page links to a finished result.
 */
export const linkStoredResult = (stored: OperationResult<'result'>, origin: string) => {
  return { ...stored, result: linkStoredImage(stored, origin) };
};

/**
 * Links the stored result of a poll that found the generation ready; progress passes unchanged.
 */
export const linkPoll = (outcome: OperationResult<'waitForGeneration'>, origin: string) => {
  if (Predicate.hasProperty(outcome, 'result')) {
    return { ...outcome, result: linkStoredImage(outcome, origin) };
  }

  return outcome;
};

/**
 * Adds the download and the detail-sized preview of its stored image to a finished generation's details.
 */
export const linkResultInfo = (info: OperationResult<'resultInfo'>, origin: string) => {
  const params = { draftId: info.draft_id, requestId: info.request_id };

  return { ...info, download_url: downloadUrl(origin, params), preview_url: previewImageUrl(imageUrl(origin, params), DETAIL_PREVIEW_WIDTH) };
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
export const loadDraftImages = Effect.fnUntraced(function* (draft: OperationResult<'read'>) {
  const images = yield* Effect.forEach(Record.toEntries(draft.images), loadImage, { concurrency: 1 });

  return { ...draft, images: Record.fromEntries(images) };
});
