import { LookupTable } from '@microeinhundert/effect-kit';
import type { Enter } from '@microeinhundert/studio-ui/shared/ui/motion/motion.ts';
import { Schema } from 'effect';

/**
 * How often a listing's query has answered with a settled page: `never`, `once` or `again`. The items of the first
 * page shown are simply there; an item that joins a later one rises into place.
 */
export const ListingAnswersSchema = Schema.Literals(['again', 'never', 'once']);

/**
 * How often a listing's query has answered with a settled page, as {@link ListingAnswersSchema} counts it.
 */
export type ListingAnswers = typeof ListingAnswersSchema.Type;

/**
 * How often a listing's query has answered with a settled page once it answered with one more.
 */
export const ANSWERS_AFTER = LookupTable.make<ListingAnswers, ListingAnswers>({
  again: 'again',
  never: 'once',
  once: 'again',
});

/**
 * How an item that joins a listing enters: it rises in only once the listing settled on a page after the first.
 */
export const JOINED_ENTER = LookupTable.make<ListingAnswers, Enter>({
  again: 'rise',
  never: 'none',
  once: 'none',
});

/**
 * Whether a listing's change plays as a view transition: only once the listing settled on a page after the first, and
 * never while something open covers it, since the transition draws its snapshot of the page above the top layer, so
 * the listing would flash over a viewer open on it.
 */
export const isListingTransition = (listed: ListingAnswers, isCovered: boolean) => {
  return listed !== 'never' && !isCovered;
};
