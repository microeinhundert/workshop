import { Spinner } from '@studio/ui/components/spinner/spinner.tsx';
import { ThinkingAura } from '@studio/ui/components/thinking-aura/thinking-aura.tsx';
import { reflow, riseIn, shrinkOut } from '@studio/ui/lib/motion.ts';
import { Option } from 'effect';
import type { Handle } from 'remix/component';

import { folderSummary, isFolderGenerating } from '#src/features/generations/model/group-folder.ts';
import type { GroupCardSchema } from '#src/features/generations/model/listing-views.ts';
import { captionOf } from '#src/features/generations/model/prompt-caption.ts';
import { FOLDER_COVER_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

import styles from '#src/features/generations/ui/group-folder/group-folder.module.css';

/**
 * Props of {@link GroupFolder}: the group it opens.
 */
interface GroupFolderProps {
  readonly card: typeof GroupCardSchema.Type;
}

/**
 * One card of a folder's stack, showing the group's cover once one of its images is ready, and a thinking aura while
 * the group generates without one.
 */
export const GroupFolderCard = (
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
            return <PreviewImage alt="" class={styles.cover} fallback="icon" sizes={FOLDER_COVER_SIZES} src={url} view="tile" />;
          },
        })}
      </div>
    );
  };
};

/**
 * A group as a folder: its cover on a stack of three cards that fans out under the pointer, with a glass label over
 * the front card naming the group and how many of its images are ready. The folder opens the group's page.
 */
export const GroupFolder = (handle: Handle<GroupFolderProps>) => {
  return () => {
    const { card } = handle.props;
    const cover = Option.fromUndefinedOr(card.imageUrl);
    const caption = captionOf(card.input?.prompt);

    return (
      <a aria-label={`${caption}, ${folderSummary(card)}`} class={styles.folder} data-rmx-prefetch="intent" href={card.viewUrl} mix={[reflow(), riseIn(), shrinkOut()]}>
        <span aria-hidden="true">
          <GroupFolderCard cover={cover} layer="back" />
          <GroupFolderCard cover={cover} layer="middle" />
          <GroupFolderCard cover={cover} generating={isFolderGenerating(card)} layer="front" />
        </span>
        <span class={styles.label}>
          <strong>{caption}</strong>
          <span class={styles.summary}>
            {isFolderGenerating(card) && <Spinner />}
            {folderSummary(card)}
          </span>
        </span>
      </a>
    );
  };
};
