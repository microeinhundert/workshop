import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/eyebrow/eyebrow.module.css';

/**
 * The small capitalized line that introduces a heading; the caller chains its text and the class that places it.
 */
export const Eyebrow = <Msg>(h: Html.H<Msg>) => {
  return h.p.class(styles.eyebrow);
};
