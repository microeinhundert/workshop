import type { Html } from '@effect/ui/html';
import { AmbientBackdrop, PreviewImage } from '@microeinhundert/studio-ui';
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
 * Options of {@link GroupCoverFrame}.
 */
interface GroupCoverFrameOptions {
  /**
   * The address of the image and its place among the group's images.
   */
  readonly props: {
    readonly index: number;
    readonly src: string;
  };
}

/**
 * One image's frame: the image shown whole over a blurred copy of itself.
 */
const GroupCoverFrame = <Msg>(h: Html.H<Msg>, options: GroupCoverFrameOptions) => {
  const { index, src } = options.props;
  const srcset = previewSourceSet(src, 'detail');

  return h.div
    .key(`cover-${src}`)
    .class(styles.frame)
    .children(
      AmbientBackdrop(h, {
        key: `cover-ambient-${src}`,
        props: {
          sizes: GROUP_COVER_SIZES,
          src,
          srcset,
        },
      }),
      PreviewImage(h, {
        key: `cover-${src}`,
        props: {
          alt: '',
          class: styles.image,
          fallback: 'blank',
          priority: coverPriority(index),
          sizes: GROUP_COVER_SIZES,
          src,
          srcset,
        },
      }),
    );
};

/**
 * The group's images laid behind its hero, the first loading first, each shown whole in its frame over a blurred copy
 * of itself, hidden from assistive technology since they only set the scene.
 */
export const GroupCover = <Msg>(h: Html.H<Msg>, options: GroupCoverOptions) => {
  return h.div
    .attr('aria-hidden', 'true')
    .class(styles.cover)
    .children(
      Array.map(options.props.images, (src, index) => {
        return GroupCoverFrame(h, {
          props: {
            index,
            src,
          },
        });
      }),
    );
};
