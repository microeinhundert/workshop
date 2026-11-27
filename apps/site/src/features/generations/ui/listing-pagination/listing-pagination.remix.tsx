import { ChevronLeftIcon } from '@studio/icons/chevron-left.tsx';
import { ChevronRightIcon } from '@studio/icons/chevron-right.tsx';
import { ButtonLink } from '@studio/ui/components/button/button.tsx';
import { Option } from 'effect';
import type { Handle } from 'remix/component';

import { type ListingStart, startsAtNewest } from '#src/features/generations/model/listing-start.ts';
import type { ListingCursor } from '#src/shared/model/listing-cursor.ts';
import { PageInset } from '#src/shared/ui/page-inset/page-inset.remix.tsx';

import styles from '#src/features/generations/ui/listing-pagination/listing-pagination.module.css';

/**
 * Props of {@link ListingPagination}: the cursor of the next page, if any, where the shown page starts, and the
 * address of the listing's page after a cursor or, without one, of its newest page.
 */
interface ListingPaginationProps {
  readonly hrefAfter: (cursor?: ListingCursor) => string;
  readonly next: Option.Option<ListingCursor>;
  readonly start: ListingStart;
}

/**
 * The paging links under a listing, as glass pills pointing the way they page: back to the newest entries when the page
 * starts later, and on to older entries when more follow.
 */
export const ListingPagination = (handle: Handle<ListingPaginationProps>) => {
  return () => {
    const { hrefAfter, next, start } = handle.props;

    return (
      <PageInset width="full">
        <div class={styles.pagination}>
          {!startsAtNewest(start) && (
            <ButtonLink class={styles.link} data-rmx-prefetch="intent" href={hrefAfter()} variant="secondary">
              <ChevronLeftIcon />
              Newest
            </ButtonLink>
          )}
          {Option.isSome(next) && (
            <ButtonLink class={styles.link} data-rmx-prefetch="intent" href={hrefAfter(next.value)} id="more" variant="secondary">
              Older
              <ChevronRightIcon />
            </ButtonLink>
          )}
        </div>
      </PageInset>
    );
  };
};
