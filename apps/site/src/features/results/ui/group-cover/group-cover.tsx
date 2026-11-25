import { Array } from 'effect';
import type { Handle } from 'remix/component';

import { coverPriority } from '#src/features/results/model/image-priority.ts';
import { GROUP_COVER_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

import styles from '#src/features/results/ui/group-cover/group-cover.module.css';

/**
 * The cover of a group's page: its newest finished images side by side, decorative beside the group's title, or an
 * empty tile while none is ready.
 */
export const GroupCover = (
  handle: Handle<{
    readonly images: readonly string[];
  }>,
) => {
  return () => {
    return (
      <div aria-hidden="true" class={styles.cover}>
        {Array.map(handle.props.images, (url, index) => {
          return <PreviewImage alt="" class={styles.image} fallback="blank" key={url} priority={coverPriority(index)} sizes={GROUP_COVER_SIZES} src={url} view="detail" />;
        })}
      </div>
    );
  };
};
