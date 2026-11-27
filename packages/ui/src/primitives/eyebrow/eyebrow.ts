import type { Html } from '@effect/ui/html';

import styles from '#src/primitives/eyebrow/eyebrow.module.css';

/**
 * Options of {@link Eyebrow}: whether it uses the smaller size at every width.
 */
export interface EyebrowOptions {
  readonly isCompact?: boolean;
}

/**
 * The small capitalized line that introduces a heading; the caller chains its text and the class that places it.
 */
export const Eyebrow = <Msg>(h: Html.H<Msg>, options: EyebrowOptions = {}) => {
  return h.p.class(styles.eyebrow, options.isCompact === true && styles.compact);
};
