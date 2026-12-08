import { Function, Match, Option } from 'effect';

import type { EmptyListingCopy } from '#src/shared/model/empty-listing-copy.ts';
import type { LibraryFilter } from '#src/shared/model/library-filter.ts';
import type { LibrarySearch } from '#src/shared/model/library-search.ts';

/**
 * The title of the library page, naming which images it shows.
 */
export const libraryLabel = (filter: LibraryFilter) => {
  return Match.value(filter).pipe(Match.when('favorites', Function.constant('Favorites')), Match.orElse(Function.constant('Library')));
};

/**
 * The line under the library's title: what the page lists, every image or the favorites.
 */
export const librarySubline = (filter: LibraryFilter) => {
  return Match.value(filter).pipe(Match.when('favorites', Function.constant('The images you starred.')), Match.orElse(Function.constant('Every image you composed, newest first.')));
};

/**
 * What the library's placeholder says while the page lists no images and no search narrows it: an invitation to a
 * first composition, or to a first favorite.
 */
const emptyUnsearchedCopy = (filter: LibraryFilter): EmptyListingCopy => {
  return Match.value(filter).pipe(
    Match.when('favorites', () => {
      return {
        text: 'Open an image and tap its star, and it will appear here.',
        title: 'No favorites yet',
      };
    }),
    Match.orElse(() => {
      return {
        text: 'Every image you compose appears here. Start with a scene and a person in your ChatGPT conversation.',
        title: 'Your library starts here',
      };
    }),
  );
};

/**
 * What the images a library page lists are called in a sentence: the favorites, or every image.
 */
const filterNoun = (filter: LibraryFilter) => {
  return Match.value(filter).pipe(Match.when('favorites', Function.constant('favorites')), Match.orElse(Function.constant('images')));
};

/**
 * What the library's placeholder says while the page lists no images: that no prompt holds the searched words, an
 * invitation to a first composition, or to a first favorite.
 */
export const emptyLibraryCopy = (filter: LibraryFilter, search: LibrarySearch | undefined): EmptyListingCopy => {
  return Option.match(Option.fromUndefinedOr(search), {
    onNone: () => {
      return emptyUnsearchedCopy(filter);
    },
    onSome: (words) => {
      return {
        text: `None of your ${filterNoun(filter)} has a prompt with “${words}”. Try other words.`,
        title: 'No matching images',
      };
    },
  });
};
