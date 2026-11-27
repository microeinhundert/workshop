import type { Html } from '@effect/ui/html';

import styles from '#src/primitives/progressive-blur/progressive-blur.module.css';

/**
 * Options of {@link ProgressiveBlur}: the edge it is strongest at, `top` unless named.
 */
export interface ProgressiveBlurOptions {
  readonly edge?: 'bottom' | 'top';
}

/**
 * A blur and a tint over what lies beneath, strongest at one edge and fading out towards the other. It is decoration:
 * hidden from assistive technology and transparent to the pointer. The caller chains the class that places and sizes
 * it.
 */
export const ProgressiveBlur = <Msg>(h: Html.H<Msg>, options: ProgressiveBlurOptions = {}) => {
  return h.div
    .attrs({
      'aria-hidden': 'true',
      'data-edge': options.edge ?? 'top',
    })
    .class(styles.blur);
};
