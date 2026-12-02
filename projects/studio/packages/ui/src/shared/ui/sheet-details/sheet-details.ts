import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/sheet-details/sheet-details.module.css';

/**
 * The column a sheet's details stand in, the body of a `SheetPanel`: its blocks one under another, a step apart; the
 * caller chains the blocks.
 */
export const SheetDetails = <Msg>(h: Html.H<Msg>) => {
  return h.div.class(styles.details);
};
