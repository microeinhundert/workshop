import { Array, Function, Match } from 'effect';

import type { GalleryFilterSchema, GalleryPageSchema } from '#src/features/generations/model/gallery-views.ts';

/**
 * The filter a library page shows its images by, absent while it shows all of them.
 */
type GalleryFilter = typeof GalleryFilterSchema.Type | undefined;

/**
 * What an empty collection's placeholder says: its title, its explanation and its closing note.
 */
export interface EmptyCollectionCopy {
  readonly note: string;
  readonly text: string;
  readonly title: string;
}

/**
 * Whether a listing page lists nothing, so it shows its placeholder instead.
 */
export const isEmptyCollection = (page: typeof GalleryPageSchema.Type) => {
  return Array.isReadonlyArrayEmpty(page.generations);
};

/**
 * The title of the library page, naming which images it shows.
 */
export const collectionLabel = (filter: GalleryFilter) => {
  return Match.value(filter).pipe(Match.when('favorites', Function.constant('Favorites')), Match.orElse(Function.constant('Library')));
};

/**
 * What the library's placeholder says while the page lists no images: an invitation to a first composition, or to a
 * first favorite.
 */
export const emptyCollectionCopy = (filter: GalleryFilter): EmptyCollectionCopy => {
  return Match.value(filter).pipe(
    Match.when('favorites', () => {
      return {
        note: 'Star it. Find it here.',
        text: 'Open an image and tap its star, and it will appear here.',
        title: 'No favorites yet',
      };
    }),
    Match.orElse(() => {
      return {
        note: 'Create in chat. Collect here.',
        text: 'Every image you compose appears here. Start with a scene and a person in your ChatGPT conversation.',
        title: 'Your library starts here',
      };
    }),
  );
};
