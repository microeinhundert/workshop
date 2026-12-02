import { LookupTable } from '@microeinhundert/effect-kit';
import { Array } from 'effect';

import type { DraftCard } from '#src/features/drafts/model/draft-card.ts';
import { UploadStageIdSchema } from '#src/features/drafts/model/stage-catalog.ts';
import { STAGE_TITLES } from '#src/features/drafts/model/stage-title.ts';

/**
 * What the card tells of the draft's progress: the state in a few words, whether nothing is missing, the images it still
 * needs, the step that comes next, and the one line its header leads with: what is still needed, or the next step.
 */
export interface DraftCardStatus {
  readonly headline: string;
  readonly isComplete: boolean;
  readonly missing: readonly string[];
  readonly next: string;
  readonly summary: string;
}

/**
 * The images a draft still needs, by the title of the stage that asks for each, in the order the images are asked.
 */
const missingImages = ({ attachments }: DraftCard) => {
  const absent = Array.filter(UploadStageIdSchema.literals, (role) => {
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
 * The line the card leads with: the images still needed, or the step that comes next once both are attached.
 */
const summaryOf = (missing: readonly string[], next: string) => {
  return Array.match(missing, {
    onEmpty: () => {
      return `Next: ${next}`;
    },
    onNonEmpty: (titles) => {
      return `Still needed: ${Array.join(titles, ' and ')}`;
    },
  });
};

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
    summary: summaryOf(missing, card.next),
  };
};
