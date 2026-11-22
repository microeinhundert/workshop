import { classNames } from '@studio/ui/lib/class-names.ts';
import type { Handle } from 'remix/component';

import { textOr } from '#src/shared/lib/present-text.ts';

import styles from '#src/shared/ui/prompt-card/prompt-card.module.css';

/**
 * Props of {@link PromptCard}: the label above its title, the note on where the prompt comes from, the prompt text,
 * if one was saved, the id of the text when other elements refer to it, whether it starts expanded, and whether it
 * stands as a card of its own or as a section of a surrounding panel.
 */
interface PromptCardProps {
  readonly label: string;
  readonly note: string;
  readonly open?: boolean;
  readonly text: null | string | undefined;
  readonly textId?: string;
  readonly variant: 'card' | 'section';
}

/**
 * The class of each variant: a card draws its own border and surface, a section takes them from its panel.
 */
const VARIANT_CLASSES = {
  card: classNames(styles.prompt, styles.card),
  section: styles.prompt,
};

/**
 * The expandable prompt an image was generated from, with a note on where the text comes from, as a card or as a
 * section of a panel.
 */
export const PromptCard = (handle: Handle<PromptCardProps>) => {
  return () => {
    const { props } = handle;

    return (
      <details class={VARIANT_CLASSES[props.variant]} open={props.open}>
        <summary class={styles.summary}>
          <span>
            <span class={styles.label}>{props.label}</span>
            <span class={styles.title}>Generation prompt</span>
          </span>
          <span aria-hidden="true" class={styles.disclosure}>
            +
          </span>
        </summary>
        <div class={styles.body}>
          <p class={styles.note}>{props.note}</p>
          <pre class={styles.text} id={props.textId}>
            {textOr(props.text, 'No prompt available.')}
          </pre>
        </div>
      </details>
    );
  };
};
