import type { Html } from '@effect/ui/html';

import styles from '#src/primitives/spinner/spinner.module.css';

/**
 * Props of {@link Spinner}: whether it is drawn at the larger size of a full-screen state.
 */
export interface SpinnerProps {
  readonly isLarge?: boolean;
}

/**
 * A small turning ring that marks work in progress; decorative, so the text beside it names the state.
 */
export const Spinner = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly props?: SpinnerProps;
  } = {},
) => {
  const props = options.props ?? {};

  return h.span.attr('aria-hidden', 'true').class(styles.spinner, props.isLarge === true && styles.large);
};
