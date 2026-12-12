import type { Html } from '@effect/ui/html';
import { Chip } from '@microeinhundert/studio-ui/shared/ui/chip/chip.ts';
import { SectionTitle } from '@microeinhundert/studio-ui/shared/ui/section-title/section-title.ts';
import { Array, String } from 'effect';

import type { DraftCardData } from '#src/features/drafts/model/draft-card.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCardDetails}.
 */
export interface DraftCardDetailsOptions {
  /**
   * The card whose prompt and options it shows.
   */
  readonly props: {
    readonly card: DraftCardData;
  };
}

/**
 * What the prompt section says: the prompt, or that there is none yet.
 */
const promptText = ({ prompt }: DraftCardData) => {
  if (String.isEmpty(prompt)) {
    return 'No prompt yet';
  }

  return prompt;
};

/**
 * The options chosen so far and the output resolution, each a chip of its name and its value.
 */
const DraftCardChoices = <Msg>(h: Html.H<Msg>, options: DraftCardDetailsOptions) => {
  const { choices, resolution } = options.props.card;

  return h.dl
    .attr('aria-label', 'Options')
    .class(styles.choices)
    .children(
      ...Array.map(
        [
          ...choices,
          {
            label: resolution,
            stage: 'Resolution',
          },
        ],
        ({ label, stage }) => {
          return Chip(h, {
            element: h.div,
            props: {
              label,
              size: 'compact',
              term: stage,
              tone: 'field',
            },
          });
        },
      ),
    );
};

/**
 * The prompt of the draft, the text the card is about, in a block of its own, and the options chosen for it beneath.
 */
export const DraftCardDetails = <Msg>(h: Html.H<Msg>, options: DraftCardDetailsOptions) => {
  const { card } = options.props;

  return h.div
    .class(styles.details)
    .children(h.div.class(styles.promptBlock).children(SectionTitle(h).class(styles.label).children('Prompt'), h.p.class(styles.prompt, String.isEmpty(card.prompt) && styles.placeholder).children(promptText(card))), DraftCardChoices(h, options));
};
