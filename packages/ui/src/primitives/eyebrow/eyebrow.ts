import type { Html } from '@effect/ui/html';

import styles from '#src/primitives/eyebrow/eyebrow.module.css';

/**
 * Props of {@link Eyebrow}: whether it uses the smaller size at every width.
 */
export interface EyebrowProps {
  readonly isCompact?: boolean;
}

/**
 * Options of {@link Eyebrow}: its `props`.
 */
export interface EyebrowOptions {
  readonly props?: EyebrowProps;
}

/**
 * The small capitalized line that introduces a heading; the caller chains its text and the class that places it.
 */
export const Eyebrow = <Msg>(h: Html.H<Msg>, options: EyebrowOptions = {}) => {
  const props = options.props ?? {};

  return h.p.class(styles.eyebrow, props.isCompact === true && styles.compact);
};
