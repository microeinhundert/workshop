import type { GalleryFilterSchema, GalleryPosition } from '#src/features/generations/model/gallery-views.ts';
import type { ListingCursor } from '#src/shared/model/listing-cursor.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * The library page that starts after a cursor, or at the newest image, showing all images or only the favorites.
 */
export const libraryPageHref = (filter: typeof GalleryFilterSchema.Type | undefined, cursor?: ListingCursor) => {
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

/**
 * Whether a listing page starts at the newest entry, so it needs no link back to the newest.
 */
export const isNewestPage = (position: GalleryPosition) => {
  return position.cursor === undefined;
};
