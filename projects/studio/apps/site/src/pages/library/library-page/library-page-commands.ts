import { Command, Router } from '@effect/ui';
import { Effect, Function, Option, Schema } from 'effect';

import { ListFavorites, ListImages } from '#src/features/generations/client/listing-queries.ts';
import { shownListing } from '#src/features/results/model/library-listings.ts';
import type { LibraryPageProps } from '#src/pages/library/library-page/library-page-messages.ts';
import { retryOptions } from '#src/shared/client/retry-options.ts';
import { LibraryQuerySchema, libraryStart } from '#src/shared/model/library-query.ts';
import { LibrarySearchSchema } from '#src/shared/model/library-search.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * Loads the library's listing again, for the "Try again" of a failed listing: it does nothing itself, and its run marks
 * the entry of the listing the library query shows stale, the favorites or every image, which refetches it.
 */
export class RetryLibrary extends Command.Service<RetryLibrary>()(
  '@microeinhundert/studio-site/pages/library/library-page/library-page-commands/RetryLibrary',
  retryOptions(LibraryQuerySchema, (query) => {
    return [
      shownListing(query, {
        favorites: ListFavorites.entry(libraryStart(query)),
        images: ListImages.entry(libraryStart(query)),
      }),
    ];
  }),
) {
  /**
   * The command, which needs nothing: its invalidation does the work.
   */
  static readonly layer = this.toLayer(Function.constant(Effect.void));
}

/**
 * Reads the words of a search as the library takes them: trimmed, none when they are blank or too long.
 */
const decodeSearch = Schema.decodeOption(LibrarySearchSchema);

/**
 * The command the library page runs to show the images whose prompt holds the given words, as typed: it writes the
 * words, trimmed, into the address, or leaves them out while they are blank, starts at the newest page and names no
 * image, and keeps the filter. It pushes the address as a page of its own, so Back returns to the library as it was,
 * and the new route comes back to the page as its props, so the command sends nothing.
 */
export const searchedLibrary = (route: (typeof LibraryPageProps.Type)['route'], search: string) => {
  return Router.patchSearch(
    StudioRoute,
    route,
    {
      cursor: undefined,
      image: undefined,
      search: Option.getOrUndefined(decodeSearch(search)),
    },
    {
      history: 'push',
    },
  ).pipe(Command.asNoop);
};
