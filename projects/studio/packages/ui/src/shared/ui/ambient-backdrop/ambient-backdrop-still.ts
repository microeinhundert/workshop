import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/ambient-backdrop/ambient-backdrop.module.css';

/**
 * Options of {@link AmbientBackdropStill}.
 */
export interface AmbientBackdropStillOptions {
  /**
   * The address of the picture it blurs.
   */
  readonly props: string;
}

/**
 * The blurred, darkened copy of a picture the page already holds, such as an inline data URL, that fills the space
 * around it as `AmbientBackdrop` does, drawn by a plain image since there is nothing to retry; hidden from assistive
 * technology. The caller places and clips its container, which positions this one.
 */
export const AmbientBackdropStill = <Msg>(h: Html.H<Msg>, options: AmbientBackdropStillOptions) => {
  return h.span
    .attr('aria-hidden', 'true')
    .class(styles.backdrop)
    .children(
      h.img
        .attrs({
          alt: '',
          src: options.props,
        })
        .class(styles.ambient),
    );
};
