import { Array, Function, Option, Predicate, Struct } from 'effect';

import type { StudioOverviewSchema } from '#src/features/drafts/model/studio-overview.ts';
import type { GalleryPageSchema, GroupCardSchema, HistoryPageSchema, SingleCardSchema } from '#src/features/generations/model/gallery-views.ts';
import type { Lineage } from '#src/features/generations/model/generation-lineage.ts';
import { isGenerationReady } from '#src/features/generations/model/generation-status.ts';
import type { PollOutcomeSchema, StoredResultSchema, UnlinkedPollOutcome, UnlinkedStoredResult } from '#src/features/generations/model/generation-views.ts';
import type { GroupDeletionSchema, GroupItemSchema, GroupStateSchema, GroupSubmissionSchema } from '#src/features/generations/model/group-views.ts';
import type { PreviewViewSchema } from '#src/features/results/model/preview-spec.ts';
import type { LineageLinkSchema, ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { presentText } from '#src/shared/lib/present-text.ts';
import { DETAIL_PREVIEW_WIDTH, GALLERY_PREVIEW_WIDTH, previewImageUrl } from '#src/shared/lib/preview-images.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * A view as a facade operation returns it: its wire shape without the links this module adds to it.
 */
type Unlinked<View, Links extends PropertyKey> = View extends unknown ? Omit<View, Links> : never;

/**
 * What links a single generation's card: the generation it shows, owned by a draft, and its status.
 */
type SingleCard = Pick<typeof SingleCardSchema.Type, 'draftId' | 'requestId' | 'status'>;

/**
 * A generation group's card, as the gallery and the history list it.
 */
type GroupCard = Unlinked<typeof GroupCardSchema.Type, 'imageUrl' | 'viewUrl'>;

/**
 * A page of generation cards as a listing operation returns it, before its cards are linked.
 */
type UnlinkedPage<
  Page extends {
    readonly generations: readonly unknown[];
  },
> = Omit<Page, 'generations'> & {
  readonly generations: readonly Unlinked<Page['generations'][number], 'imageUrl' | 'viewUrl'>[];
};

/**
 * A member of a generation group before its preview and download links.
 */
type GroupItem = Unlinked<typeof GroupItemSchema.Type, 'downloadUrl' | 'imageUrl'>;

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
  readonly view: typeof PreviewViewSchema.Type;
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
      return {
        imageUrl: previewImageUrl(
          imageUrl(origin, {
            draftId,
            requestId,
          }),
          width,
          view,
        ),
      };
    },
  });
};

/**
 * The generation whose image a card or member shows: its own, once it is ready.
 */
const readyImageId = (shown: { readonly requestId: string; readonly status: string }) => {
  return Option.filter(presentText(shown.requestId), () => {
    return isGenerationReady(shown.status);
  });
};

/**
 * The page of a generation group.
 */
const groupUrl = (origin: string, group: GenerationParams) => {
  return absolute(origin, studioRoutes.pages.group.href(group));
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
const linkGroupCard = (card: GroupCard, origin: string): typeof GroupCardSchema.Type => {
  const context: PreviewContext = {
    draftId: card.draftId,
    origin,
    view: 'gallery',
  };

  return {
    ...card,
    viewUrl: groupUrl(origin, card),
    ...previewLink(card.coverRequestId, context),
  };
};

/**
 * The result page of a finished single card.
 */
const resultPageLink = (card: SingleCard, origin: string) => {
  if (!isGenerationReady(card.status)) {
    return {};
  }

  return {
    viewUrl: resultPageUrl(origin, card),
  };
};

/**
 * A single generation's card with its result page and its preview once it is ready.
 */
const linkSingleCard = <Card extends SingleCard>(card: Card, origin: string): Card & Pick<typeof SingleCardSchema.Type, 'imageUrl' | 'viewUrl'> => {
  return {
    ...card,
    ...resultPageLink(card, origin),
    ...previewLink(readyImageId(card), {
      draftId: card.draftId,
      origin,
      view: 'gallery',
    }),
  };
};

/**
 * Adds the gallery and connection page links to the Studio overview.
 */
export const linkOverview = (overview: Unlinked<typeof StudioOverviewSchema.Type, 'galleryUrl' | 'setupUrl'>, origin: string): typeof StudioOverviewSchema.Type => {
  return {
    ...overview,
    galleryUrl: absolute(origin, studioRoutes.pages.generations.href()),
    setupUrl: absolute(origin, studioRoutes.pages.connection.href()),
  };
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
export const linkGallery = (page: UnlinkedPage<typeof GalleryPageSchema.Type>, origin: string): typeof GalleryPageSchema.Type => {
  return {
    ...page,
    generations: linkCards(page.generations, origin),
  };
};

/**
 * Links every entry of a page of a draft's generation history.
 */
export const linkHistory = (page: UnlinkedPage<typeof HistoryPageSchema.Type>, origin: string): typeof HistoryPageSchema.Type => {
  return {
    ...page,
    generations: linkCards(page.generations, origin),
  };
};

/**
 * A group member with its detail-sized preview and its download once it is ready.
 */
const linkGroupItem = (item: GroupItem, origin: string): typeof GroupItemSchema.Type => {
  const linked = Struct.assign(
    item,
    previewLink(readyImageId(item), {
      draftId: item.draftId,
      origin,
      view: 'detail',
    }),
  );

  if (!isGenerationReady(item.status)) {
    return linked;
  }

  return {
    ...linked,
    downloadUrl: downloadUrl(origin, item),
  };
};

/**
 * A generation group's state before its page and its members' links.
 */
type UnlinkedGroup = Omit<typeof GroupStateSchema.Type, 'items' | 'viewUrl'> & {
  readonly items: readonly GroupItem[];
};

/**
 * Links a generation group to its page and links each of its members.
 */
export const linkGroup = (group: UnlinkedGroup, origin: string): typeof GroupStateSchema.Type => {
  const items = Array.map(group.items, (item) => {
    return linkGroupItem(item, origin);
  });

  return {
    ...group,
    items,
    viewUrl: groupUrl(origin, group),
  };
};

/**
 * Links the group a group request submitted images into, keeping whether images of the request remain.
 */
export const linkGroupSubmission = (
  submission: Pick<typeof GroupSubmissionSchema.Type, 'submissionRemaining'> & UnlinkedGroup,
  origin: string,
): Pick<typeof GroupSubmissionSchema.Type, 'submissionRemaining'> & typeof GroupStateSchema.Type => {
  return {
    ...linkGroup(submission, origin),
    submissionRemaining: submission.submissionRemaining,
  };
};

/**
 * Links a deleted generation group to the page it had.
 */
export const linkGroupDeletion = (deletion: Unlinked<typeof GroupDeletionSchema.Type, 'viewUrl'>, origin: string): typeof GroupDeletionSchema.Type => {
  return {
    ...deletion,
    viewUrl: groupUrl(origin, deletion),
  };
};

/**
 * A finished result's stored image with its download and detail page links.
 */
const linkStoredImage = (stored: UnlinkedStoredResult, origin: string): (typeof StoredResultSchema.Type)['result'] => {
  return {
    ...stored.result,
    downloadUrl: downloadUrl(origin, stored),
    viewUrl: resultPageUrl(origin, stored),
  };
};

/**
 * Adds the download and detail page links to a finished result.
 */
export const linkStoredResult = (stored: UnlinkedStoredResult, origin: string): typeof StoredResultSchema.Type => {
  return {
    ...stored,
    result: linkStoredImage(stored, origin),
  };
};

/**
 * Links the stored result of a poll that found the generation ready; progress passes unchanged.
 */
export const linkPoll = (outcome: UnlinkedPollOutcome, origin: string): typeof PollOutcomeSchema.Type => {
  if (Predicate.hasProperty(outcome, 'result')) {
    return {
      ...outcome,
      result: linkStoredImage(outcome, origin),
    };
  }

  return outcome;
};

/**
 * The page a lineage relation points to: the group's page for the group, otherwise the related generation's result
 * page.
 */
const lineageLink = (lineage: Lineage, origin: string): typeof LineageLinkSchema.Type => {
  if (lineage.relation === 'group') {
    return {
      relation: lineage.relation,
      url: groupUrl(origin, lineage.ref),
    };
  }

  return {
    relation: lineage.relation,
    url: resultPageUrl(origin, lineage.ref),
  };
};

/**
 * Adds the download and the detail-sized preview of its stored image to a finished generation's details, and links
 * the generations and group it relates to.
 */
export const linkResultInfo = (
  info: Unlinked<typeof ResultInfoSchema.Type, 'downloadUrl' | 'lineage' | 'previewUrl'> & {
    readonly lineage: readonly Lineage[];
  },
  origin: string,
): typeof ResultInfoSchema.Type => {
  return {
    ...info,
    downloadUrl: downloadUrl(origin, info),
    lineage: Array.map(info.lineage, (lineage) => {
      return lineageLink(lineage, origin);
    }),
    previewUrl: previewImageUrl(imageUrl(origin, info), DETAIL_PREVIEW_WIDTH),
  };
};
