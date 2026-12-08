import type { Html } from '@effect/ui/html';
import { LibraryIcon } from '@microeinhundert/studio-icons/shared/ui/library.ts';
import { StarIcon } from '@microeinhundert/studio-icons/shared/ui/star.ts';
import { ButtonLink } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { Match, Predicate, Struct } from 'effect';

import { emptyLibraryCopy } from '#src/features/generations/model/library-display.ts';
import type { LibraryQuery } from '#src/shared/model/library-query.ts';
import { libraryPageHref } from '#src/shared/ui/listing-pages.ts';
import { PageState } from '#src/shared/ui/page-state/page-state.ts';

/**
 * Options of {@link LibraryImagesEmptyState}.
 */
export interface LibraryImagesEmptyStateOptions {
  /**
   * The library query whose empty state it draws: its filter, and the words searched for, if any.
   */
  readonly props: LibraryQuery;
}

/**
 * The empty state of a search that no image matches: it leads back to the images of the filter without the search.
 */
const LibraryImagesEmptyStateSearch = <Msg>(h: Html.H<Msg>, options: LibraryImagesEmptyStateOptions) => {
  const { filter, search } = options.props;

  return PageState(h, {
    action: [
      ButtonLink(h, {
        props: {
          href: libraryPageHref(Struct.omit(options.props, ['cursor', 'search'])),
          variant: 'secondary',
        },
      }).children('Clear search'),
    ],
    icon: [LibraryIcon(h)],
    props: emptyLibraryCopy(filter, search),
  });
};

/**
 * The empty state of the library: a search no image matches leads back to the images without it, the favorites point
 * back to every image, the whole library to the chat that composes them.
 */
export const LibraryImagesEmptyState = <Msg>(h: Html.H<Msg>, options: LibraryImagesEmptyStateOptions) => {
  const { filter, search } = options.props;

  if (Predicate.isNotUndefined(search)) {
    return LibraryImagesEmptyStateSearch(h, options);
  }

  const copy = emptyLibraryCopy(filter, search);

  return Match.value(filter).pipe(
    Match.when('favorites', () => {
      return PageState(h, {
        action: [
          ButtonLink(h, {
            props: {
              href: libraryPageHref({}),
              variant: 'secondary',
            },
          }).children('Show all images'),
        ],
        icon: [StarIcon(h)],
        props: copy,
      });
    }),
    Match.orElse(() => {
      return PageState(h, {
        icon: [LibraryIcon(h)],
        props: copy,
      });
    }),
  );
};
