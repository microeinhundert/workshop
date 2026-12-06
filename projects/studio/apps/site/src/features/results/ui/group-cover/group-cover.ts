import type { Html } from '@effect/ui/html';
import { PreviewImage } from '@microeinhundert/studio-ui/shared/ui/preview-image/preview-image.ts';
import { Array } from 'effect';

import { coverPriority } from '#src/features/results/model/image-priority.ts';
import { previewSourceSet } from '#src/shared/lib/preview-images.ts';
import { GROUP_COVER_SIZES } from '#src/shared/ui/grid-sizes.ts';

import styles from '#src/features/results/ui/group-cover/group-cover.module.css';

/**
 * Props of {@link GroupCover}: the addresses of the group's images behind its hero.
 */
export interface GroupCoverProps {
  readonly images: readonly string[];
}

/**
 * Options of {@link GroupCover}.
 */
export interface GroupCoverOptions {
  /**
   * The props of the cover.
   */
  readonly props: GroupCoverProps;
}

/**
 * The group's images laid behind its hero, the first loading first, hidden from assistive technology since they only
 * set the scene.
 */
export const GroupCover = <Msg>(h: Html.H<Msg>, options: GroupCoverOptions) => {
  const { props } = options;

  return h.div
    .attr('aria-hidden', 'true')
    .class(styles.cover)
    .children(
      Array.map(props.images, (src, index) => {
        return PreviewImage(h, {
          key: `cover-${src}`,
          props: {
            alt: '',
            class: styles.image,
            fallback: 'blank',
            priority: coverPriority(index),
            sizes: GROUP_COVER_SIZES,
            src,
            srcset: previewSourceSet(src, 'detail'),
          },
        });
      }),
    );
};
