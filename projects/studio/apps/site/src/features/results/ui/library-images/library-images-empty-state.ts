import type { Html } from '@effect/ui/html';
import { LibraryIcon } from '@microeinhundert/studio-icons/shared/ui/library.ts';
import { StarIcon } from '@microeinhundert/studio-icons/shared/ui/star.ts';
import { ButtonLink } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { Match } from 'effect';

import { emptyLibraryCopy } from '#src/features/generations/model/library-display.ts';
import type { LibraryFilter } from '#src/shared/model/library-filter.ts';
import { libraryPageHref } from '#src/shared/ui/listing-pages.ts';
import { PageState } from '#src/shared/ui/page-state/page-state.ts';

/**
 * Options of {@link LibraryImagesEmptyState}.
 */
export interface LibraryImagesEmptyStateOptions {
  /**
   * The filter whose empty state it draws.
   */
  readonly props: LibraryFilter;
}

/**
 * The empty state of the library: the favorites point back to every image, the whole library to the chat that
 * composes them.
 */
export const LibraryImagesEmptyState = <Msg>(h: Html.H<Msg>, options: LibraryImagesEmptyStateOptions) => {
  const copy = emptyLibraryCopy(options.props);

  return Match.value(options.props).pipe(
    Match.when('favorites', () => {
      return PageState(h, {
        action: [
          ButtonLink(h, {
            props: {
              href: libraryPageHref(undefined),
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
