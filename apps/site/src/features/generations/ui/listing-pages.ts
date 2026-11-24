import type { LibraryFilter } from '#src/features/generations/model/library-query.ts';
import type { ListingCursor } from '#src/shared/model/listing-cursor.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * The library page that starts after a cursor, or at the newest image, showing all images or only the favorites.
 */
export const libraryPageHref = (filter: LibraryFilter, cursor?: ListingCursor) => {
  return studioRoutes.pages.generations.href(null, {
    searchParams: {
      cursor,
      filter,
    },
  });
};

/**
 * The groups page that starts after a cursor, or at the newest group.
 */
export const groupsPageHref = (cursor?: ListingCursor) => {
  return studioRoutes.pages.groups.href(null, {
    searchParams: {
      cursor,
    },
  });
};
