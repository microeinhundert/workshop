import type { Html } from '@effect/ui/html';

import styles from '#src/primitives/spinner/spinner.module.css';

/**
 * Options of {@link Spinner}: whether it is drawn at the larger size of a full-screen state.
 */
export interface SpinnerOptions {
  readonly isLarge?: boolean;
}

/**
 * A small turning ring that marks work in progress; decorative, so the text beside it names the state.
 */
export const Spinner = <Msg>(h: Html.H<Msg>, options: SpinnerOptions = {}) => {
  return h.span.attr('aria-hidden', 'true').class(styles.spinner, options.isLarge === true && styles.large);
};
