import { ButtonLink } from '@studio/ui/components/button/button.tsx';
import { Option, Predicate } from 'effect';
import type { Handle } from 'remix/component';

import type { GalleryFilterSchema } from '#src/features/generations/model/gallery-views.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import type { GalleryPosition } from '#src/shared/rpc/studio-queries.ts';

import styles from '#src/features/generations/ui/gallery-pagination/gallery-pagination.module.css';

/**
 * Props of {@link GalleryPagination}: the filter of the shown generations, if any, the position the shown page starts
 * at and the cursor of the next page, if there is one.
 */
interface GalleryPaginationProps {
  readonly filter?: typeof GalleryFilterSchema.Type | undefined;
  readonly next: Option.Option<string>;
  readonly position: GalleryPosition;
}

/**
 * Link to the gallery page with the given filter, if any, that starts at the given cursor, or at the newest page.
 */
const pageHref = (filter: typeof GalleryFilterSchema.Type | undefined, cursor?: string) => {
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
    const { filter, next, position } = handle.props;

    return (
      <div class={styles.pagination}>
        {Predicate.isNotUndefined(position.cursor) && (
          <ButtonLink data-rmx-prefetch="intent" href={pageHref(filter)} variant="secondary">
            Back to newest
          </ButtonLink>
        )}
        {Option.isSome(next) && (
          <ButtonLink data-rmx-prefetch="intent" href={pageHref(filter, next.value)} id="more" variant="secondary">
            Next generations <span aria-hidden="true">→</span>
          </ButtonLink>
        )}
      </div>
    );
  };
};
