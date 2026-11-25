import { Function, Match } from 'effect';

import type { LibraryFilter } from '#src/features/generations/model/library-query.ts';
import type { EmptyListingCopy } from '#src/features/generations/model/listing-display.ts';

/**
 * The title of the library page, naming which images it shows.
 */
export const libraryLabel = (filter: LibraryFilter) => {
  return Match.value(filter).pipe(Match.when('favorites', Function.constant('Favorites')), Match.orElse(Function.constant('Library')));
};

/**
 * What the library's placeholder says while the page lists no images: an invitation to a first composition, or to a
 * first favorite.
 */
export const emptyLibraryCopy = (filter: LibraryFilter): EmptyListingCopy => {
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
