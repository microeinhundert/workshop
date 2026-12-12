import type { Html } from '@effect/ui/html';

import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.ts';

import styles from '#src/shared/ui/ambient-backdrop/ambient-backdrop.module.css';

/**
 * Props of {@link AmbientBackdrop}: the picture it blurs, as the picture's address, its source set and the sizes it is
 * drawn at.
 */
export interface AmbientBackdropProps {
  readonly sizes: string;
  readonly src: string;
  readonly srcset: string;
}

/**
 * Options of {@link AmbientBackdrop}.
 */
export interface AmbientBackdropOptions {
  /**
   * The key of its image, unique among the previews of one view: the picture's own address by default, which two
   * backdrops of the same picture in one view must not share.
   */
  readonly key?: string;
  /**
   * The props of the backdrop.
   */
  readonly props: AmbientBackdropProps;
}

/**
 * The blurred, darkened copy of a picture that fills the space its whole picture leaves in a frame (a full-screen
 * viewer, a tile, a cover), hidden from assistive technology: the caller places its container, which positions this
 * one.
 */
export const AmbientBackdrop = <Msg>(h: Html.H<Msg>, options: AmbientBackdropOptions) => {
  const { sizes, src, srcset } = options.props;

  return h.span
    .attr('aria-hidden', 'true')
    .class(styles.backdrop)
    .children(
      PreviewImage(h, {
        key: options.key ?? `ambient-${src}`,
        props: {
          alt: '',
          class: styles.ambient,
          fallback: 'blank',
          sizes,
          src,
          srcset,
        },
      }),
    );
};
