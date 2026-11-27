import { Spinner } from '@studio/ui/components/spinner/spinner.tsx';
import { ThinkingAura } from '@studio/ui/components/thinking-aura/thinking-aura.tsx';
import { reflow, riseIn, shrinkOut } from '@studio/ui/lib/motion.ts';
import { Option } from 'effect';
import type { Handle } from 'remix/component';

import { groupTitle } from '#src/features/generations/model/group-display.ts';
import { folderName, folderSummary, isFolderGenerating, stackDepth } from '#src/features/generations/model/group-folder.ts';
import type { GroupCardSchema } from '#src/features/generations/model/listing-views.ts';
import { TILE_GRID_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

import styles from '#src/features/generations/ui/group-folder/group-folder.module.css';

/**
 * Props of {@link GroupFolder}: the group it opens.
 */
interface GroupFolderProps {
  readonly card: typeof GroupCardSchema.Type;
}

/**
 * One image of a folder's stack, showing the group's cover once one of its images is ready, and a thinking aura while
 * the group generates without one.
 */
const GroupFolderCard = (
  handle: Handle<{
    readonly cover: Option.Option<string>;
    readonly generating?: boolean;
    readonly layer: 'back' | 'front' | 'middle';
  }>,
) => {
  return () => {
    const { cover, generating, layer } = handle.props;

    return (
      <div class={styles[layer]}>
        {Option.match(cover, {
          onNone: () => {
            return generating === true && <ThinkingAura />;
          },
          onSome: (url) => {
            return <PreviewImage alt="" class={styles.cover} fallback="icon" sizes={TILE_GRID_SIZES.folders} src={url} view="tile" />;
          },
        })}
      </div>
    );
  };
};

/**
 * The stack of a folder: the group's cover on top of up to two more images of it, each turned a little so its edges
 * show, as many as the group holds; the pile spreads under the pointer.
 */
const GroupFolderStack = (handle: Handle<GroupFolderProps>) => {
  return () => {
    const { card } = handle.props;
    const cover = Option.fromUndefinedOr(card.imageUrl);
    const depth = stackDepth(card);

    return (
      <span aria-hidden="true" class={styles.stack}>
        {depth > 2 && <GroupFolderCard cover={cover} layer="back" />}
        {depth > 1 && <GroupFolderCard cover={cover} layer="middle" />}
        <GroupFolderCard cover={cover} generating={isFolderGenerating(card)} layer="front" />
      </span>
    );
  };
};

/**
 * A group as a stack of its images: the cover on a pile that spreads under the pointer, over a caption that counts
 * the group's images and gives the day it was made, or how many are ready while it generates. The folder opens the
 * group's page and is named for screen readers by what it holds, never by a prompt.
 */
export const GroupFolder = (handle: Handle<GroupFolderProps>) => {
  return () => {
    const { card } = handle.props;

    return (
      <a aria-label={folderName(card)} class={styles.folder} data-rmx-prefetch="intent" href={card.viewUrl} mix={[reflow(), riseIn(), shrinkOut()]}>
        <GroupFolderStack card={card} />
        <span class={styles.label}>
          <strong>{groupTitle(card)}</strong>
          <span class={styles.summary}>
            {isFolderGenerating(card) && <Spinner />}
            {folderSummary(card)}
          </span>
        </span>
      </a>
    );
  };
};
