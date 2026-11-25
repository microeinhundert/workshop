import { classNames } from '@studio/ui/lib/class-names.ts';
import { Predicate } from 'effect';
import type { Handle, RemixNode } from 'remix/component';

import { textOr } from '#src/shared/lib/present-text.ts';

import styles from '#src/shared/ui/prompt-card/prompt-card.module.css';

/**
 * Props of {@link PromptCard} and {@link PromptCardSection}: the label above the prompt, the note on where the prompt
 * comes from, the prompt text, if one was saved, the content drawn in its place, such as the text with its citations
 * marked, and the id of the text when other elements refer to it.
 */
interface PromptCardProps {
  readonly children?: RemixNode;
  readonly label: string;
  readonly note: string;
  readonly text: null | string | undefined;
  readonly textId?: string;
}

/**
 * Props of {@link PromptCardText}: the prompt text, if one was saved, the content drawn in its place, if any, and its
 * id, if other elements refer to it.
 */
interface PromptCardTextProps {
  readonly children?: RemixNode;
  readonly text: null | string | undefined;
  readonly textId: string | undefined;
}

/**
 * The content drawn in place of the prompt text, the prompt text, or a placeholder when none was saved.
 */
export const PromptCardText = (handle: Handle<PromptCardTextProps>) => {
  return () => {
    const { children, text, textId } = handle.props;

    if (Predicate.isNotUndefined(children)) {
      return (
        <pre class={styles.text} id={textId}>
          {children}
        </pre>
      );
    }

    return (
      <pre class={styles.text} id={textId}>
        {textOr(text, 'No prompt available.')}
      </pre>
    );
  };
};

/**
 * The prompt an image was generated from as a card of its own that expands to show the text, with a note on where the
 * text comes from.
 */
export const PromptCard = (handle: Handle<PromptCardProps>) => {
  return () => {
    const { props } = handle;

    return (
      <details class={classNames(styles.prompt, styles.card)}>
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
          <PromptCardText text={props.text} textId={props.textId} />
        </div>
      </details>
    );
  };
};

/**
 * The prompt an image was generated from as a section of a panel, always shown: its label as the heading, the note on
 * where the text comes from and the text itself.
 */
export const PromptCardSection = (handle: Handle<PromptCardProps>) => {
  return () => {
    const { props } = handle;

    return (
      <section aria-labelledby="prompt-title" class={styles.section}>
        <h3 class={styles.label} id="prompt-title">
          {props.label}
        </h3>
        <p class={styles.note}>{props.note}</p>
        <PromptCardText text={props.text} textId={props.textId}>
          {props.children}
        </PromptCardText>
      </section>
    );
  };
};
