import { Array, type DateTime, Filter, Option, pipe, Result } from 'effect';

import { listingCount } from '#src/features/generations/model/listing-display.ts';
import { GenerationCardSchema, type ListingPage } from '#src/features/generations/model/listing-views.ts';
import { cardImageIn, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { countedNoun } from '#src/shared/lib/counted-noun.ts';

/**
 * The images a page of the library shows, in the order of the page: each single generation it lists, its day and moment
 * told in the viewer's zone, or in UTC while that is not known; a group card shows no image of its own, since its
 * members are listed on their own.
 */
export const pageImages = (page: ListingPage, zone: Option.Option<DateTime.TimeZone>): readonly ViewerImage[] => {
  return Array.filterMap(page.generations, (card) => {
    return pipe(card, Filter.fromPredicate(GenerationCardSchema.guards.single), Result.map(cardImageIn(zone)));
  });
};

/**
 * How many images a page of the library shows, and whether older ones follow on another page.
 */
export const pageCount = (page: ListingPage) => {
  return listingCount(page, countedNoun(pageImages(page, Option.none()).length, 'image'));
};
