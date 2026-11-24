import { Array } from 'effect';
import type { Handle } from 'remix/component';

import type { GalleryPageSchema, GalleryPosition } from '#src/features/generations/model/gallery-views.ts';
import { pageGroups } from '#src/features/generations/model/group-folders.ts';
import { GalleryPagination } from '#src/features/generations/ui/gallery-pagination/gallery-pagination.tsx';
import { GroupFolder } from '#src/features/generations/ui/group-folder/group-folder.tsx';
import { groupsPageHref } from '#src/features/generations/ui/listing-pages.ts';

import styles from '#src/features/generations/ui/groups-content/groups-content.module.css';

/**
 * Props of {@link GroupsContent}: the page of groups it shows and where that page starts.
 */
interface GroupsContentProps {
  readonly page: typeof GalleryPageSchema.Type;
  readonly position: GalleryPosition;
}

/**
 * The folders of a loaded groups page, two across on a phone and more as the screen widens, followed by the links to
 * older and newest groups.
 */
export const GroupsContent = (handle: Handle<GroupsContentProps>) => {
  return () => {
    const { page, position } = handle.props;

    return (
      <div class={styles.content}>
        <div class={styles.folders}>
          {Array.map(pageGroups(page), (card) => {
            return <GroupFolder card={card} key={card.requestId} />;
          })}
        </div>
        <GalleryPagination hrefAfter={groupsPageHref} next={page.nextCursor} position={position} />
      </div>
    );
  };
};
