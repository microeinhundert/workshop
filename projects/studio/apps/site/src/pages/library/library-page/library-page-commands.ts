import { Command, Router } from '@effect/ui';
import { Option, Schema } from 'effect';

import type { LibraryPageProps } from '#src/pages/library/library-page/library-page-messages.ts';
import { LibrarySearchSchema } from '#src/shared/model/library-search.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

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
