import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { LoadingText } from '@microeinhundert/studio-ui/shared/ui/loading/loading.ts';

import { textOr } from '#src/shared/lib/present-text.ts';

import styles from '#src/shared/ui/prompt-card/prompt-card.module.css';

/**
 * Props of {@link PromptCardSection}: the label, the note and the text of one section.
 */
export interface PromptCardSectionProps {
  /**
   * Whether the note and the text are stand-ins while the prompt loads.
   */
  readonly isPlaceholder: boolean;
  /**
   * The label above the prompt.
   */
  readonly label: string;
  /**
   * The id of the label, which names the section.
   */
  readonly labelledBy: string;
  /**
   * The note on where the prompt comes from.
   */
  readonly note: string;
  /**
   * The prompt text, if one was saved.
   */
  readonly text: null | string | undefined;
}

/**
 * Options of {@link PromptCardSection}.
 */
export interface PromptCardSectionOptions<Msg, Content extends View.Children<Msg> = readonly []> {
  /**
   * The content of the section.
   */
  readonly content?: Content;
  /**
   * The props of {@link PromptCardSection}.
   */
  readonly props: PromptCardSectionProps;
}

/**
 * The prompt an image was generated from as a section of a panel, always shown: its label as the heading, the note on
 * where the text comes from and the text itself, or the `content` drawn in its place, such as the text with its
 * citations marked; a placeholder when no prompt was saved. While the prompt loads, the note and the text are drawn
 * as shimmering bars of their stand-ins' length.
 */
export const PromptCardSection = <Msg, Content extends View.Children<Msg> = readonly []>(h: Html.H<Msg>, options: PromptCardSectionOptions<Msg, Content>) => {
  const { isPlaceholder, label, labelledBy, note, text } = options.props;

  return h.section
    .attr('aria-labelledby', labelledBy)
    .class(styles.section)
    .children(
      h.h3.attr('id', labelledBy).class(styles.label).children(label),
      h.p.class(styles.note).children(
        LoadingText(h, {
          props: {
            isPlaceholder,
          },
        }).children(note),
      ),
      h.pre.class(styles.text).children(
        LoadingText(h, {
          props: {
            isPlaceholder,
          },
        }).children(options.content ?? textOr(text, 'No prompt available.')),
      ),
    );
};
