import { Option } from 'effect';
import type { Handle } from 'remix/component';

import { studioRoutes } from '@/shared/routes/studio-routes';
import { ButtonLink } from '@/shared/ui/button';

import styles from '@/features/generations/ui/gallery-pagination.module.css';

/**
 * Props of {@link GalleryPagination}: the cursor the shown page starts at (empty for the newest page) and the cursor
 * of the next page, if there is one.
 */
interface GalleryPaginationProps {
  readonly cursor: string;
  readonly next: Option.Option<string>;
}

/**
 * Link to the gallery page that starts at a cursor.
 */
const pageHref = (cursor: string) => {
  return studioRoutes.pages.generations.href(null, { searchParams: { cursor } });
};

/**
 * Links back to the newest page and on to the next page, each shown only when it applies.
 */
export const GalleryPagination = (handle: Handle<GalleryPaginationProps>) => {
  return () => {
    const { cursor, next } = handle.props;

    return (
      <div class={styles.pagination}>
        {cursor !== '' && (
          <ButtonLink data-rmx-prefetch="intent" href={studioRoutes.pages.generations.href()} variant="secondary">
            Back to newest
          </ButtonLink>
        )}
        {Option.isSome(next) && (
          <ButtonLink data-rmx-prefetch="intent" href={pageHref(next.value)} id="more" variant="secondary">
            Next generations <span aria-hidden="true">→</span>
          </ButtonLink>
        )}
      </div>
    );
  };
};
