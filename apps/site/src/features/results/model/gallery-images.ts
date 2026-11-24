import { Array, Option, String } from 'effect';

import { type GalleryPageSchema, GenerationCardSchema } from '#src/features/generations/model/gallery-views.ts';
import { MORE_BELOW } from '#src/features/generations/model/group-folders.ts';
import { cardImage, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { countedNoun } from '#src/shared/lib/counted-noun.ts';

/**
 * One page of a gallery listing.
 */
type GalleryPage = typeof GalleryPageSchema.Type;

/**
 * The images a page of the library shows, in the order of the page: each single generation it lists; a group card
 * shows no image of its own, since its members are listed on their own.
 */
export const pageImages = (page: GalleryPage): readonly ViewerImage[] => {
  return Array.map(Array.filter(page.generations, GenerationCardSchema.guards.single), cardImage);
};

/**
 * How many images a page of the library shows, and whether older ones follow on another page.
 */
export const pageCount = (page: GalleryPage) => {
  const count = countedNoun(pageImages(page).length, 'image');

  if (Option.isNone(page.nextCursor)) {
    return count;
  }

  return String.concat(count, MORE_BELOW);
};
