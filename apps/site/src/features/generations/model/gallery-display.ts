import { Array, DateTime, Function, Match, Option, String } from 'effect';

import type { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { type GalleryFilterSchema, type GalleryPageSchema, GenerationCardSchema } from '#src/features/generations/model/gallery-views.ts';
import { isGenerationPending, isGenerationReady } from '#src/features/generations/model/generation-status.ts';
import { countedNoun } from '#src/shared/lib/counted-noun.ts';
import { isPresentText } from '#src/shared/lib/present-text.ts';
import type { ListingCursor } from '#src/shared/model/listing-cursor.ts';

/**
 * A gallery card: one generation, or a group of them.
 */
type GenerationCard = typeof GenerationCardSchema.Type;

/**
 * Whether a generation is a favorite, and since when.
 */
type FavoriteState = typeof FavoriteStateSchema.Type;

/**
 * The filter a gallery page shows its generations by, absent while it shows all of them.
 */
type GalleryFilter = typeof GalleryFilterSchema.Type | undefined;

/**
 * What the gallery's empty placeholder says: its title, its explanation and its closing note.
 */
interface EmptyCollectionCopy {
  readonly note: string;
  readonly text: string;
  readonly title: string;
}

/**
 * Longest prompt excerpt shown on a card, keeping cards a uniform height.
 */
const PROMPT_PREVIEW_LENGTH = 180;

/**
 * Date format for card dates; formatted in UTC so server and browser render the same text.
 */
const CREATED_DATE_FORMAT = {
  day: 'numeric',
  locale: 'en-GB',
  month: 'short',
  year: 'numeric',
} satisfies Intl.DateTimeFormatOptions & {
  readonly locale: string;
};

/**
 * The creation date shown on a card.
 */
export const createdDate = (card: GenerationCard) => {
  return DateTime.formatUtc(card.created, CREATED_DATE_FORMAT);
};

/**
 * The visual state of a card's status pill: ready, still pending, or an error.
 */
export const cardState = (card: GenerationCard) => {
  if (isGenerationReady(card.status)) {
    return 'ready';
  }

  if (isGenerationPending(card.status) || card.status === 'Submitting') {
    return 'pending';
  }

  return 'error';
};

/**
 * The card's title, naming whether it shows a group or a single composition.
 */
export const cardTitle = GenerationCardSchema.match({
  group: Function.constant('Generation group'),
  single: Function.constant('Person composition'),
});

/**
 * The label of the card's view link.
 */
export const viewLabel = GenerationCardSchema.match({
  group: Function.constant('View group'),
  single: Function.constant('View composition'),
});

/**
 * Accessible label of a card's delete button, naming its date so screen reader users can tell cards apart.
 */
export const deleteLabel = GenerationCardSchema.match({
  group: (card) => {
    return `Delete group from ${createdDate(card)}`;
  },
  single: (card) => {
    return `Delete generation from ${createdDate(card)}`;
  },
});

/**
 * The generation a card's star marks, which only a single generation's card has.
 */
export const cardFavorite = GenerationCardSchema.match({
  group: () => {
    return Option.none<FavoriteState>();
  },
  single: (card) => {
    return Option.some<FavoriteState>(card);
  },
});

/**
 * The image count a group card's preview shows; a single generation's card has none.
 */
export const groupImageCount = GenerationCardSchema.match({
  group: (card) => {
    return Option.some(`${card.count} images`);
  },
  single: () => {
    return Option.none();
  },
});

/**
 * How many of a group card's images are ready; a single generation's card shows no progress.
 */
export const groupProgress = GenerationCardSchema.match({
  group: (card) => {
    return Option.some(`${card.counts.ready} of ${card.count} ready`);
  },
  single: () => {
    return Option.none();
  },
});

/**
 * The prompt excerpt shown on a card, from the input its generation was made from, or a placeholder when no caption
 * was saved.
 */
export const promptPreview = (card: GenerationCard) => {
  const prompt = card.input?.prompt;

  if (!isPresentText(prompt)) {
    return 'No caption saved';
  }

  return String.takeLeft(prompt, PROMPT_PREVIEW_LENGTH);
};

/**
 * Status line summarising how many generations a page shows and whether more exist.
 */
export const collectionNotice = (count: number, nextCursor: Option.Option<ListingCursor>) => {
  const more = Option.isSome(nextCursor) ? ' · more available' : '';

  return `${countedNoun(count, 'generation')} shown${more}`;
};

/**
 * Whether a gallery page lists no generations, so it invites a first composition.
 */
export const isEmptyCollection = (page: typeof GalleryPageSchema.Type) => {
  return Array.isReadonlyArrayEmpty(page.generations);
};

/**
 * The label above the grid, naming which generations the page shows.
 */
export const collectionLabel = (filter: GalleryFilter) => {
  return Match.value(filter).pipe(Match.when('favorites', Function.constant('FAVORITES')), Match.orElse(Function.constant('ALL GENERATIONS')));
};

/**
 * What the gallery's placeholder says while the page lists no generations: an invitation to a first composition, or
 * to a first favorite.
 */
export const emptyCollectionCopy = (filter: GalleryFilter): EmptyCollectionCopy => {
  return Match.value(filter).pipe(
    Match.when('favorites', () => {
      return {
        note: 'Star it. Find it here.',
        text: 'Star a generation in the library, on its result page or in its group, and it will appear here.',
        title: 'No favorites yet.',
      };
    }),
    Match.orElse(() => {
      return {
        note: 'Create in chat. Collect here.',
        text: 'Your saved compositions will appear here. Start with a scene and a person in your ChatGPT conversation.',
        title: 'Your collection starts here.',
      };
    }),
  );
};
