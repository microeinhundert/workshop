import { Array, DateTime, Option, Order, String } from 'effect';

import type { GalleryPageSchema, GenerationCardSchema } from '#src/features/generations/model/gallery-views.ts';
import { isGenerationPending, isGenerationReady } from '#src/features/generations/model/generation-status.ts';
import { countedNoun } from '#src/shared/lib/counted-noun.ts';
import { isPresentText } from '#src/shared/lib/present-text.ts';

/**
 * A gallery card: one generation, or a group of them.
 */
type GenerationCard = typeof GenerationCardSchema.Type;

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
 * Cards ordered by creation time, newest first.
 */
const NEWEST_FIRST = Order.flip(
  Order.mapInput(DateTime.Order, (card: GenerationCard) => {
    return card.created;
  }),
);

/**
 * Whether a card shows a group of generations.
 */
const isGroupCard = (card: GenerationCard) => {
  return card.kind === 'bulk';
};

/**
 * Orders cards by creation time, newest first.
 */
export const newestFirst = (cards: readonly GenerationCard[]) => {
  return Array.sort(cards, NEWEST_FIRST);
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
export const cardTitle = (card: GenerationCard) => {
  if (isGroupCard(card)) {
    return 'Generation group';
  }

  return 'Person composition';
};

/**
 * The label of the card's view link.
 */
export const viewLabel = (card: GenerationCard) => {
  if (isGroupCard(card)) {
    return 'View group';
  }

  return 'View composition';
};

/**
 * Accessible label of a card's delete button, naming its date so screen reader users can tell cards apart.
 */
export const deleteLabel = (card: GenerationCard) => {
  if (isGroupCard(card)) {
    return `Delete group from ${createdDate(card)}`;
  }

  return `Delete generation from ${createdDate(card)}`;
};

/**
 * The image count a group card's preview shows; a single generation's card has none.
 */
export const groupImageCount = (card: GenerationCard) => {
  if (!isGroupCard(card)) {
    return Option.none();
  }

  return Option.some(`${card.count} images`);
};

/**
 * How many of a group card's images are ready; a single generation's card shows no progress.
 */
export const groupProgress = (card: GenerationCard) => {
  if (!isGroupCard(card)) {
    return Option.none();
  }

  return Option.some(`${card.counts.ready} of ${card.count} ready`);
};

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
export const collectionNotice = (count: number, nextCursor: Option.Option<string>) => {
  const more = Option.isSome(nextCursor) ? ' · more available' : '';

  return `${countedNoun(count, 'generation')} shown${more}`;
};

/**
 * Whether a gallery page lists no generations, so it invites a first composition.
 */
export const isEmptyCollection = (page: typeof GalleryPageSchema.Type) => {
  return Array.isReadonlyArrayEmpty(page.generations);
};
