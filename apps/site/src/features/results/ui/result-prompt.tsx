import { textOr } from '@studio/shared/lib/present-text.ts';
import type { Handle } from 'remix/component';

import type { PromptDetails } from '#src/features/generations/model/prompt-details.ts';
import { PROMPT_NOTES } from '#src/features/results/model/prompt-notes.ts';

import styles from '#src/features/results/ui/result-prompt.module.css';

/**
 * The expandable generation prompt, with a note on where the shown text comes from.
 */
export const ResultPrompt = (handle: Handle<{ readonly prompt: PromptDetails }>) => {
  return () => {
    const { prompt } = handle.props;

    return (
      <details class={styles.prompt} open>
        <summary class={styles.summary}>
          <span>
            <span class={styles.label}>BEHIND THE IMAGE</span>
            <span class={styles.title}>Generation prompt</span>
          </span>
          <span aria-hidden="true" class={styles.disclosure}>
            +
          </span>
        </summary>
        <div class={styles.body}>
          <p class={styles.note}>{PROMPT_NOTES[prompt.source]}</p>
          <pre class={styles.text}>{textOr(prompt.text, 'No prompt available.')}</pre>
        </div>
      </details>
    );
  };
};
