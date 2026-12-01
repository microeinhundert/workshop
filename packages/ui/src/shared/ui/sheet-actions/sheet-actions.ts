import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/sheet-actions/sheet-actions.module.css';

/**
 * Options of {@link SheetActions}: the primary action, or none, and the secondary one. Each is a child of the row as
 * given, so the requirements of both reach the component that renders the row.
 */
export interface SheetActionsOptions<Msg, Primary extends View.Input<Msg, unknown>, Secondary extends View.Input<Msg, unknown>> {
  readonly primary: Primary;
  readonly secondary: Secondary;
}

/**
 * The row of a sheet's actions: a primary and a secondary button, each half the row.
 */
export const SheetActions = <Msg, const Primary extends View.Input<Msg, unknown>, const Secondary extends View.Input<Msg, unknown>>(h: Html.H<Msg>, options: SheetActionsOptions<Msg, Primary, Secondary>) => {
  return h.div.class(styles.actions).children(options.primary, options.secondary);
};
