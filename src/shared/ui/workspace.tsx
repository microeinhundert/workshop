import type { Handle, RemixNode } from 'remix/component';

import styles from '@/shared/ui/workspace.module.css';

/**
 * The main landmark beside the sidebar that holds a page's content; the skip link targets it.
 */
export const Workspace = (handle: Handle<{ readonly children?: RemixNode }>) => {
  return () => {
    return (
      <main class={styles.workspace} id="main">
        {handle.props.children}
      </main>
    );
  };
};
