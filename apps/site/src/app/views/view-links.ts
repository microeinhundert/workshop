import { Array, Function, Match, Option, Predicate, Struct } from 'effect';

import type { StudioLinks } from '#src/app/views/studio-links.ts';
import type { StudioOverviewSchema } from '#src/features/drafts/model/studio-overview.ts';
import type { Lineage } from '#src/features/generations/model/generation-lineage.ts';
import { isGenerationReady } from '#src/features/generations/model/generation-status.ts';
import type { PollOutcomeSchema, StoredResultSchema, UnlinkedPollOutcome, UnlinkedStoredResult } from '#src/features/generations/model/generation-views.ts';
import type { GroupDeletionSchema, GroupItemSchema, GroupStateSchema, GroupSubmissionSchema } from '#src/features/generations/model/group-views.ts';
import type { GroupCardSchema, HistoryPageSchema, ListingPage, SingleCardSchema } from '#src/features/generations/model/listing-views.ts';
import type { PreviewViewSchema } from '#src/features/results/model/preview-spec.ts';
import type { ResultReference, UnlinkedResultReference } from '#src/features/results/model/result-references.ts';
import type { LineageLinkSchema, ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { DETAIL_PREVIEW_WIDTH, previewImageUrl, TILE_PREVIEW_WIDTH } from '#src/shared/lib/preview-images.ts';
import { type DraftId, GENERATION_REF_KEYS, type GenerationRef, type RequestId } from '#src/shared/model/identifiers.ts';

/**
 * A view as a facade operation returns it: its wire shape without the links this module adds to it.
 */
type Unlinked<View, Links extends PropertyKey> = View extends unknown ? Omit<View, Links> : never;

/**
 * What links a single generation's card: its kind, the generation it shows, owned by a draft, and its status.
 */
type SingleCard = Pick<typeof SingleCardSchema.Type, 'draftId' | 'kind' | 'requestId' | 'status'>;

/**
 * A generation group's card, as a listing and a draft's history show it.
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
 * Where a preview is shown: the links of the viewer's origin, the draft that owns the generation and the view it
 * renders in.
 */
interface PreviewContext {
  readonly draftId: DraftId;
  readonly links: StudioLinks;
  readonly view: typeof PreviewViewSchema.Type;
}

/**
 * The preview image link of a generation in a view, when it has an image.
 */
const previewLink = (coverId: Option.Option<RequestId>, { draftId, links, view }: PreviewContext) => {
  const width = Match.value(view).pipe(Match.when('detail', Function.constant(DETAIL_PREVIEW_WIDTH)), Match.when('tile', Function.constant(TILE_PREVIEW_WIDTH)), Match.exhaustive);

  return Option.match(coverId, {
    onNone: Function.constant({}),
    onSome: (requestId) => {
      return {
        imageUrl: previewImageUrl(
          links.image({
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
const readyImageId = (shown: { readonly requestId: RequestId; readonly status: string }) => {
  return Option.liftPredicate(shown.requestId, () => {
    return isGenerationReady(shown.status);
  });
};

/**
 * Whether a card shows a generation group rather than a single generation, by its kind. The cards here are not linked
 * yet, so `GenerationCardSchema.match` and its guards, which take linked cards, do not apply.
 */
const isGroupCard = (card: GroupCard | SingleCard): card is GroupCard => {
  return card.kind === 'group';
};

/**
 * A group card with its group page and the preview of its cover image.
 */
const linkGroupCard = (card: GroupCard, links: StudioLinks): typeof GroupCardSchema.Type => {
  const context: PreviewContext = {
    draftId: card.draftId,
    links,
    view: 'tile',
  };

  return {
    ...card,
    viewUrl: links.group(card),
    ...previewLink(card.coverRequestId, context),
  };
};

/**
 * The result page of a finished single card.
 */
const resultPageLink = (card: SingleCard, links: StudioLinks) => {
  if (!isGenerationReady(card.status)) {
    return {};
  }

  return {
    viewUrl: links.result(card),
  };
};

/**
 * A single generation's card with its result page and its preview once it is ready.
 */
const linkSingleCard = <Card extends SingleCard>(card: Card, links: StudioLinks): Card & Pick<typeof SingleCardSchema.Type, 'imageUrl' | 'viewUrl'> => {
  return {
    ...card,
    ...resultPageLink(card, links),
    ...previewLink(readyImageId(card), {
      draftId: card.draftId,
      links,
      view: 'tile',
    }),
  };
};

/**
 * Adds the library and connection page links to the Studio overview.
 */
export const linkOverview = (overview: Unlinked<typeof StudioOverviewSchema.Type, 'libraryUrl' | 'setupUrl'>, links: StudioLinks): typeof StudioOverviewSchema.Type => {
  return {
    ...overview,
    libraryUrl: links.library,
    setupUrl: links.connection,
  };
};

/**
 * Links every card of a list of generations, as a listing and a draft's history show them.
 */
const linkCards = <Card extends SingleCard>(cards: readonly (Card | GroupCard)[], links: StudioLinks) => {
  return Array.map(cards, (card) => {
    if (isGroupCard(card)) {
      return linkGroupCard(card, links);
    }

    return linkSingleCard(card, links);
  });
};

/**
 * Links every card of a listing page.
 */
export const linkListing = (page: UnlinkedPage<ListingPage>, links: StudioLinks): ListingPage => {
  return {
    ...page,
    generations: linkCards(page.generations, links),
  };
};

/**
 * Links every entry of a page of a draft's generation history.
 */
export const linkHistory = (page: UnlinkedPage<typeof HistoryPageSchema.Type>, links: StudioLinks): typeof HistoryPageSchema.Type => {
  return {
    ...page,
    generations: linkCards(page.generations, links),
  };
};

/**
 * A group member with its detail-sized preview and its download once it is ready.
 */
const linkGroupItem = (item: GroupItem, links: StudioLinks): typeof GroupItemSchema.Type => {
  const linked = Struct.assign(
    item,
    previewLink(readyImageId(item), {
      draftId: item.draftId,
      links,
      view: 'detail',
    }),
  );

  if (!isGenerationReady(item.status)) {
    return linked;
  }

  return {
    ...linked,
    downloadUrl: links.download(item),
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
export const linkGroup = (group: UnlinkedGroup, links: StudioLinks): typeof GroupStateSchema.Type => {
  const items = Array.map(group.items, (item) => {
    return linkGroupItem(item, links);
  });

  return {
    ...group,
    items,
    viewUrl: links.group(group),
  };
};

/**
 * Links the group a group request submitted images into, keeping whether images of the request remain.
 */
export const linkGroupSubmission = (
  submission: Pick<typeof GroupSubmissionSchema.Type, 'submissionRemaining'> & UnlinkedGroup,
  links: StudioLinks,
): Pick<typeof GroupSubmissionSchema.Type, 'submissionRemaining'> & typeof GroupStateSchema.Type => {
  return {
    ...linkGroup(submission, links),
    submissionRemaining: submission.submissionRemaining,
  };
};

/**
 * Links a deleted generation group to the page it had.
 */
export const linkGroupDeletion = (deletion: Unlinked<typeof GroupDeletionSchema.Type, 'viewUrl'>, links: StudioLinks): typeof GroupDeletionSchema.Type => {
  return {
    ...deletion,
    viewUrl: links.group(deletion),
  };
};

/**
 * A finished result's stored image with its download and detail page links.
 */
const linkStoredImage = (stored: UnlinkedStoredResult, links: StudioLinks): (typeof StoredResultSchema.Type)['result'] => {
  return {
    ...stored.result,
    downloadUrl: links.download(stored),
    viewUrl: links.result(stored),
  };
};

/**
 * Adds the download and detail page links to a finished result.
 */
export const linkStoredResult = (stored: UnlinkedStoredResult, links: StudioLinks): typeof StoredResultSchema.Type => {
  return {
    ...stored,
    result: linkStoredImage(stored, links),
  };
};

/**
 * Links the stored result of a poll that found the generation ready; progress passes unchanged.
 */
export const linkPoll = (outcome: UnlinkedPollOutcome, links: StudioLinks): typeof PollOutcomeSchema.Type => {
  if (Predicate.hasProperty(outcome, 'result')) {
    return {
      ...outcome,
      result: linkStoredImage(outcome, links),
    };
  }

  return outcome;
};

/**
 * The page a lineage relation points to: the group's page for the group, otherwise the related generation's result
 * page.
 */
const lineageLink = (lineage: Lineage, links: StudioLinks): typeof LineageLinkSchema.Type => {
  const url = Match.value(lineage.relation).pipe(
    Match.when('group', () => {
      return links.group(lineage.ref);
    }),
    Match.whenOr('parent', 'repeatOf', () => {
      return links.result(lineage.ref);
    }),
    Match.exhaustive,
  );

  return {
    relation: lineage.relation,
    url,
  };
};

/**
 * Adds the tile-sized preview and the download of its original to a reference image of a finished generation.
 */
const linkReference = (generation: GenerationRef, reference: UnlinkedResultReference, links: StudioLinks): ResultReference => {
  const address = {
    ...generation,
    imageNumber: reference.imageNumber,
  };

  return {
    ...reference,
    downloadUrl: links.referenceDownload(address),
    previewUrl: previewImageUrl(links.referenceImage(address), TILE_PREVIEW_WIDTH, 'tile'),
  };
};

/**
 * Adds the download and the detail-sized preview of its stored image to a finished generation's details, links the
 * generations and group it relates to, and the previews and originals of its reference images.
 */
export const linkResultInfo = (
  info: Unlinked<typeof ResultInfoSchema.Type, 'downloadUrl' | 'lineage' | 'previewUrl' | 'references'> & {
    readonly lineage: readonly Lineage[];
    readonly references: readonly UnlinkedResultReference[];
  },
  links: StudioLinks,
): typeof ResultInfoSchema.Type => {
  const generation = Struct.pick(info, GENERATION_REF_KEYS);

  return {
    ...info,
    downloadUrl: links.download(info),
    lineage: Array.map(info.lineage, (lineage) => {
      return lineageLink(lineage, links);
    }),
    previewUrl: previewImageUrl(links.image(info), DETAIL_PREVIEW_WIDTH),
    references: Array.map(info.references, (reference) => {
      return linkReference(generation, reference, links);
    }),
  };
};
