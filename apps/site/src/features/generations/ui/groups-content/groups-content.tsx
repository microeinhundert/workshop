import { Array } from 'effect';
import type { Handle } from 'remix/component';

import { pageGroups } from '#src/features/generations/model/group-folders.ts';
import type { ListingStart } from '#src/features/generations/model/listing-start.ts';
import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { GroupFolder } from '#src/features/generations/ui/group-folder/group-folder.remix.tsx';
import { groupsPageHref } from '#src/features/generations/ui/listing-pages.ts';
import { ListingPagination } from '#src/features/generations/ui/listing-pagination/listing-pagination.remix.tsx';
import { PageInset } from '#src/shared/ui/page-inset/page-inset.remix.tsx';
import { TileGrid } from '#src/shared/ui/tile-grid/tile-grid.remix.tsx';

import styles from '#src/features/generations/ui/groups-content/groups-content.module.css';

/**
 * Props of {@link GroupsContent}: the page of groups it shows and where that page starts.
 */
interface GroupsContentProps {
  readonly page: ListingPage;
  readonly start: ListingStart;
}

/**
 * The folders of a loaded groups page, two across on a phone and more as the screen widens, followed by the links to
 * older and newest groups.
 */
export const GroupsContent = (handle: Handle<GroupsContentProps>) => {
  return () => {
    const { page, start } = handle.props;

    return (
      <div class={styles.content}>
        <PageInset width="full">
          <TileGrid layout="folders">
            {Array.map(pageGroups(page), (card) => {
              return <GroupFolder card={card} key={card.requestId} />;
            })}
          </TileGrid>
        </PageInset>
        <ListingPagination hrefAfter={groupsPageHref} next={page.nextCursor} start={start} />
      </div>
    );
  };
};
