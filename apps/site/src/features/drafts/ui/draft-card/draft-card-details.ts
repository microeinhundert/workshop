import type { Html } from '@effect/ui/html';
import { SectionTitle } from '@studio/ui/shared/ui/section-title/section-title.ts';
import { Array, String } from 'effect';

import type { DraftCard } from '#src/features/drafts/model/draft-card.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCardDetails}: the card whose prompt and options it shows, as its `props`.
 */
export interface DraftCardDetailsOptions {
  readonly props: {
    readonly card: DraftCard;
  };
}

/**
 * What the prompt section says: the prompt, or that there is none yet.
 */
const promptText = ({ prompt }: DraftCard) => {
  if (String.isEmpty(prompt)) {
    return 'No prompt yet';
  }

  return prompt;
};

/**
 * The options chosen so far and the output resolution, each a name and its value.
 */
const DraftCardChoices = <Msg>(h: Html.H<Msg>, options: DraftCardDetailsOptions) => {
  const { choices, resolution } = options.props.card;

  return h.dl.class(styles.choices).children(
    ...Array.map(
      [
        ...choices,
        {
          label: resolution,
          stage: 'Resolution',
        },
      ],
      ({ label, stage }) => {
        return h.div.class(styles.choice).children(h.dt.class(styles.term).children(stage), h.dd.class(styles.value).children(label));
      },
    ),
  );
};

/**
 * The prompt of the draft and the options chosen for it.
 */
export const DraftCardDetails = <Msg>(h: Html.H<Msg>, options: DraftCardDetailsOptions) => {
  return h.div.class(styles.section).children(SectionTitle(h).children('Prompt'), h.p.class(styles.prompt).children(promptText(options.props.card)), SectionTitle(h).children('Options'), DraftCardChoices(h, options));
};
