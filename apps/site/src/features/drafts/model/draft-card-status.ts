import { LookupTable } from '@studio/effect-kit';
import { Array, Tuple } from 'effect';

import type { DraftCard } from '#src/features/drafts/model/draft-card.ts';
import { STAGE_TITLES } from '#src/features/drafts/model/stage-title.ts';

/**
 * What the card tells of the draft's progress: the state in a few words, whether nothing is missing, the images it still
 * needs and the step that comes next.
 */
export interface DraftCardStatus {
  readonly headline: string;
  readonly isComplete: boolean;
  readonly missing: readonly string[];
  readonly next: string;
}

/**
 * The images every draft needs, in the order they are asked.
 */
const IMAGE_ROLES = Tuple.make('scene', 'person');

/**
 * The images a draft still needs, by the title of the stage that asks for each.
 */
const missingImages = ({ attachments }: DraftCard) => {
  const absent = Array.filter(IMAGE_ROLES, (role) => {
    return !attachments[role];
  });

  return Array.map(absent, (role) => {
    return STAGE_TITLES.get(role);
  });
};

/**
 * The state of a draft in a few words, by what it waits for: the assistant's turn, the result or the person.
 */
const HEADLINES = LookupTable.make<DraftCard['awaiting'], string>({
  assistant: 'Assistant is working',
  result: 'Generating',
  user: 'Waiting for you',
});

/**
 * The status of a draft's attachments and turn, as its card shows it.
 */
export const draftCardStatus = (card: DraftCard): DraftCardStatus => {
  const missing = missingImages(card);

  return {
    headline: HEADLINES.get(card.awaiting),
    isComplete: Array.isArrayEmpty(missing),
    missing,
    next: card.next,
  };
};
