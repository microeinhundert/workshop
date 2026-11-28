import type { Html } from '@effect/ui/html';

import styles from '#src/primitives/state-pill/state-pill.module.css';

/**
 * Props of {@link StatePill}: its tone; `ready` and `error` are colored, any other tone is neutral.
 */
export interface StatePillProps {
  readonly tone?: string;
}

/**
 * Options of {@link StatePill}: its `props`.
 */
export interface StatePillOptions {
  readonly props?: StatePillProps;
}

/**
 * A small rounded label that reports a state; the caller chains its label and, when other elements refer to it, its
 * id.
 */
export const StatePill = <Msg>(h: Html.H<Msg>, options: StatePillOptions = {}) => {
  const props = options.props ?? {};

  return h.span.attr('data-state', props.tone).class(styles.pill);
};
