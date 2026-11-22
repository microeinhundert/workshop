import { ButtonLink } from '@studio/ui/components/button/button.tsx';
import { Option, Predicate } from 'effect';
import type { Handle } from 'remix/component';

import type { GalleryFilterSchema, GalleryQuery } from '#src/features/generations/model/gallery-views.ts';
import type { ListingCursor } from '#src/shared/model/listing-cursor.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

import styles from '#src/features/generations/ui/gallery-pagination/gallery-pagination.module.css';

/**
 * Props of {@link GalleryPagination}: the cursor of the next page, if there is one, and the gallery query that names
 * the shown page.
 */
interface GalleryPaginationProps {
  readonly next: Option.Option<ListingCursor>;
  readonly query: GalleryQuery;
}

/**
 * Link to the gallery page with the given filter, if any, that starts at the given cursor, or at the newest page.
 */
const pageHref = (filter: typeof GalleryFilterSchema.Type | undefined, cursor?: ListingCursor) => {
  return studioRoutes.pages.generations.href(null, {
    searchParams: {
      cursor,
      filter,
    },
  });
};

/**
 * Links back to the newest page and on to the next page, each shown only when it applies.
 */
export const GalleryPagination = (handle: Handle<GalleryPaginationProps>) => {
  return () => {
    const { next, query } = handle.props;

    return (
      <div class={styles.pagination}>
        {Predicate.isNotUndefined(query.cursor) && (
          <ButtonLink data-rmx-prefetch="intent" href={pageHref(query.filter)} variant="secondary">
            Back to newest
          </ButtonLink>
        )}
        {Option.isSome(next) && (
          <ButtonLink data-rmx-prefetch="intent" href={pageHref(query.filter, next.value)} id="more" variant="secondary">
            Next generations <span aria-hidden="true">→</span>
          </ButtonLink>
        )}
      </div>
    );
  };
};
