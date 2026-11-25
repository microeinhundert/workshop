import type { Handle } from 'remix/component';

import { classNames } from '#src/lib/class-names.ts';

import styles from '#src/components/spinner/spinner.module.css';

/**
 * Props of {@link Spinner}: whether it is drawn at the larger size of a full-screen state.
 */
interface SpinnerProps {
  readonly large?: boolean;
}

/**
 * A small turning ring that marks work in progress; decorative, so the text beside it names the state.
 */
export const Spinner = (handle: Handle<SpinnerProps>) => {
  return () => {
    return (
      <span
        aria-hidden="true"
        class={classNames(styles.spinner, {
          [styles.large]: handle.props.large,
        })}
      />
    );
  };
};
