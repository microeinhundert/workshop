import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/sheet-actions/sheet-actions.module.css';

/**
 * Options of {@link SheetActions}: the actions it holds, its `view`.
 */
export interface SheetActionsOptions<Msg, Actions extends View.Children<Msg>> {
  readonly view: Actions;
}

/**
 * The row of a sheet's actions: a primary and a secondary button, each half the row.
 */
export const SheetActions = <Msg, const Actions extends View.Children<Msg>>(h: Html.H<Msg>, options: SheetActionsOptions<Msg, Actions>) => {
  return h.div.class(styles.actions).children(options.view);
};
