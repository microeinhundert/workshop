import type { Html } from '@effect/ui/html';

import styles from '#src/primitives/state-pill/state-pill.module.css';

/**
 * Options of {@link StatePill}: its tone; `ready` and `error` are colored, any other tone is neutral.
 */
export interface StatePillOptions {
  readonly tone?: string;
}

/**
 * A small rounded label that reports a state; the caller chains its label and, when other elements refer to it, its
 * id.
 */
export const StatePill = <Msg>(h: Html.H<Msg>, options: StatePillOptions = {}) => {
  return h.span.attr('data-state', options.tone).class(styles.pill);
};
