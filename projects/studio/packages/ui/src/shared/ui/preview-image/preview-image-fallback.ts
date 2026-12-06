import { Component, Mount } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { ImageOffIcon } from '@microeinhundert/studio-icons/shared/ui/image-off.ts';

import { Motion } from '#src/shared/ui/motion/motion.ts';

import styles from '#src/shared/ui/preview-image/preview-image.module.css';

/**
 * Fades its element in, for content that takes the place of other content in the same frame: a preview's fallback, or
 * a preview tried again.
 */
export const FADE_IN = Motion.Animate({
  enter: 'fade',
  isLeaving: false,
  layout: '',
}).pipe(
  Mount.map(() => {
    return Component.noop;
  }),
);

/**
 * Options of {@link PreviewImageFallback}.
 */
export interface PreviewImageFallbackOptions {
  /**
   * The props of the fallback.
   */
  readonly props: {
    readonly class: string | undefined;
    readonly isLabelled: boolean;
  };
}

/**
 * The fallback of a preview that could not be loaded: a crossed-out picture on a dim red ground, over "Preview
 * unavailable" when labelled. The picture alone is decorative, since an image drawn that small sits beside its label.
 */
export const PreviewImageFallback = <Msg>(h: Html.H<Msg>, options: PreviewImageFallbackOptions) => {
  const { class: placement, isLabelled } = options.props;

  return h.span
    .attrs({
      'aria-hidden': isLabelled ? undefined : 'true',
      'data-fallback': isLabelled ? 'labelled' : 'icon',
    })
    .class(styles.unavailable, placement)
    .onMount(FADE_IN)
    .children(ImageOffIcon(h), isLabelled ? h.span.class(styles.label).children('Preview unavailable') : []);
};
