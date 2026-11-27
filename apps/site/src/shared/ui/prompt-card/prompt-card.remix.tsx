import { Skeleton, type SkeletonWidth } from '@studio/ui/components/skeleton/skeleton.tsx';
import { Array, Predicate } from 'effect';
import type { Handle, RemixNode } from 'remix/component';

import { textOr } from '#src/shared/lib/present-text.ts';

import styles from '#src/shared/ui/prompt-card/prompt-card.module.css';

/**
 * Props of {@link PromptCardSection}: the label above the prompt, the note on where the prompt comes from, the prompt
 * text, if one was saved, the content drawn in its place, such as the text with its citations marked, and the id of
 * the label, which names the section.
 */
interface PromptCardSectionProps {
  readonly children?: RemixNode;
  readonly label: string;
  readonly note: string;
  readonly text: null | string | undefined;
  readonly titleId: string;
}

/**
 * Props of {@link PromptCardText}: the prompt text, if one was saved, and the content drawn in its place, if any.
 */
interface PromptCardTextProps {
  readonly children?: RemixNode;
  readonly text: null | string | undefined;
}

/**
 * The content drawn in place of the prompt text, the prompt text, or a placeholder when none was saved.
 */
const PromptCardText = (handle: Handle<PromptCardTextProps>) => {
  return () => {
    const { children, text } = handle.props;

    if (Predicate.isNotUndefined(children)) {
      return <pre class={styles.text}>{children}</pre>;
    }

    return <pre class={styles.text}>{textOr(text, 'No prompt available.')}</pre>;
  };
};

/**
 * How wide each line of the prompt is while it loads: a paragraph that ends on a short line.
 */
const PENDING_LINE_WIDTHS: readonly SkeletonWidth[] = ['full', 'full', 'wide', 'full', 'half'];

/**
 * The prompt section while its prompt loads: its label, the line its note will stand on and its text block holding
 * placeholder lines.
 */
export const PromptCardPending = (
  handle: Handle<{
    readonly label: string;
  }>,
) => {
  return () => {
    return (
      <section class={styles.section}>
        <h3 class={styles.label}>{handle.props.label}</h3>
        <Skeleton class={styles.pendingNote} form="line" width="wide" />
        <div class={styles.pendingText}>
          {Array.map(PENDING_LINE_WIDTHS, (width, index) => {
            return <Skeleton form="line" key={index} width={width} />;
          })}
        </div>
      </section>
    );
  };
};

/**
 * The prompt an image was generated from as a section of a panel, always shown: its label as the heading, the note on
 * where the text comes from and the text itself.
 */
export const PromptCardSection = (handle: Handle<PromptCardSectionProps>) => {
  return () => {
    const { props } = handle;

    return (
      <section aria-labelledby={props.titleId} class={styles.section}>
        <h3 class={styles.label} id={props.titleId}>
          {props.label}
        </h3>
        <p class={styles.note}>{props.note}</p>
        <PromptCardText text={props.text}>{props.children}</PromptCardText>
      </section>
    );
  };
};
