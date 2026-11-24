import { ButtonLink } from '@studio/ui/components/button/button.tsx';
import { Option } from 'effect';
import type { Handle } from 'remix/component';

import type { GalleryPosition } from '#src/features/generations/model/gallery-views.ts';
import { isNewestPage } from '#src/features/generations/ui/listing-pages.ts';
import type { ListingCursor } from '#src/shared/model/listing-cursor.ts';

import styles from '#src/features/generations/ui/gallery-pagination/gallery-pagination.module.css';

/**
 * Props of {@link GalleryPagination}: the cursor of the next page, if any, where the shown page starts, and the
 * address of the listing's page after a cursor or, without one, of its newest page.
 */
interface GalleryPaginationProps {
  readonly hrefAfter: (cursor?: ListingCursor) => string;
  readonly next: Option.Option<ListingCursor>;
  readonly position: GalleryPosition;
}

/**
 * The paging links under a listing: back to the newest entries when the page starts later, and on to older entries
 * when more follow.
 */
export const GalleryPagination = (handle: Handle<GalleryPaginationProps>) => {
  return () => {
    const { hrefAfter, next, position } = handle.props;

    return (
      <div class={styles.pagination}>
        {!isNewestPage(position) && (
          <ButtonLink data-rmx-prefetch="intent" href={hrefAfter()} variant="secondary">
            Back to newest
          </ButtonLink>
        )}
        {Option.isSome(next) && (
          <ButtonLink data-rmx-prefetch="intent" href={hrefAfter(next.value)} id="more" variant="secondary">
            Older
          </ButtonLink>
        )}
      </div>
    );
  };
};
