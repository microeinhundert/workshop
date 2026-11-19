import type { Handle, RemixNode } from 'remix/component';

import styles from '@/shared/ui/private-label.module.css';

/**
 * The note on a page's top line saying who can see the page.
 */
export const PrivateLabel = (handle: Handle<{ readonly children?: RemixNode }>) => {
  return () => {
    return <span class={styles.label}>{handle.props.children}</span>;
  };
};
