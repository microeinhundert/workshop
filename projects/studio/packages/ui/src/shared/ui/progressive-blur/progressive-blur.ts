import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/progressive-blur/progressive-blur.module.css';

/**
 * Props of {@link ProgressiveBlur}: the edge it is strongest at, `top` unless named.
 */
export interface ProgressiveBlurProps {
  readonly edge?: 'bottom' | 'top';
}

/**
 * Options of {@link ProgressiveBlur}.
 */
export interface ProgressiveBlurOptions {
  /**
   * The props of the blur.
   */
  readonly props?: ProgressiveBlurProps;
}

/**
 * A blur and a tint over what lies beneath, strongest at one edge and fading out towards the other. It is decoration:
 * hidden from assistive technology and transparent to the pointer. The caller chains the class that places and sizes
 * it.
 */
export const ProgressiveBlur = <Msg>(h: Html.H<Msg>, options: ProgressiveBlurOptions = {}) => {
  const props = options.props ?? {};

  return h.div
    .attrs({
      'aria-hidden': 'true',
      'data-edge': props.edge ?? 'top',
    })
    .class(styles.blur);
};
