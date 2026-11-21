import type { Handle, RemixNode } from 'remix/component';

import styles from '#src/components/state-pill/state-pill.module.css';

/**
 * Props of {@link StatePill}: its label, its tone (`ready` and `error` are colored) and its id when other elements
 * refer to it.
 */
interface StatePillProps {
  readonly children?: RemixNode;
  readonly id?: string;
  readonly tone?: string;
}

/**
 * A small rounded label that reports a state.
 */
export const StatePill = (handle: Handle<StatePillProps>) => {
  return () => {
    return (
      <span class={styles.pill} data-state={handle.props.tone} id={handle.props.id}>
        {handle.props.children}
      </span>
    );
  };
};
