import type { Handle } from 'remix/component';

import type { GroupStateSchema } from '@/features/generations/model/group-views';
import { textOr } from '@/shared/lib/present-text';

import styles from '@/features/generations/ui/group-prompt.module.css';

/**
 * The collapsible prompt every member of the group was generated from.
 */
export const GroupPrompt = (handle: Handle<{ readonly group: typeof GroupStateSchema.Type }>) => {
  return () => {
    return (
      <details class={styles.prompt}>
        <summary class={styles.summary}>Generation prompt</summary>
        <p class={styles.note}>All images use this group's saved prompt, references and resolution.</p>
        <pre class={styles.text} id="group-prompt">
          {textOr(handle.props.group.promptDetails.text, 'No prompt available.')}
        </pre>
      </details>
    );
  };
};
