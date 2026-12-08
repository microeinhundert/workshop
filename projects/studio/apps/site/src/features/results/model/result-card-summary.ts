import { Array, Function, Match, Option, pipe, String } from 'effect';

import { generationPhase } from '#src/features/generations/model/generation-status.ts';
import { activeNote, failureNote } from '#src/features/results/model/failure-note.ts';
import { formatSize } from '#src/features/results/model/file-labels.ts';
import type { ResultCardImageSchema } from '#src/features/results/model/result-card.ts';
import { creationDay } from '#src/shared/model/creation-day.ts';

/**
 * The model that renders every image of the Studio.
 */
const RESULT_CARD_MODEL = 'FLUX 3.1 Image';

/**
 * The space that keeps a size or a day on one line when the summary wraps between them.
 */
const NO_BREAK_SPACE = '\u00A0';

/**
 * Where an image stands in the card: its position, counted from one, and how many images the card holds.
 */
export interface ResultCardPlace {
  readonly count: number;
  readonly position: number;
}

/**
 * The short summary beside an image's buttons: its size once known and the day it was created once known, told apart by
 * a middle dot.
 */
export const imageSummary = (image: typeof ResultCardImageSchema.Type) => {
  const parts = [Option.map(Option.fromUndefinedOr(image.size), formatSize), Option.map(Option.fromUndefinedOr(image.created), creationDay)];

  return pipe(Array.getSomes(parts), Array.map(String.replaceAll(' ', NO_BREAK_SPACE)), Array.join(' · '));
};

/**
 * The title of the card's header: what the card holds and the model that rendered it, told apart by a middle dot.
 */
export const cardTitle = (count: number) => {
  if (count === 1) {
    return `Result · ${RESULT_CARD_MODEL}`;
  }

  return `Group · ${count} images · ${RESULT_CARD_MODEL}`;
};

/**
 * Whether an image is still being generated, which its stand-in shows as a status.
 */
export const isGenerating = (image: typeof ResultCardImageSchema.Type) => {
  return generationPhase(image.status) === 'active';
};

/**
 * What stands where an image's picture would be: the progress of one still generating in user words, and why a
 * finished or ended one has no picture, with the reason its generation stored for a failure.
 */
export const pictureNote = (image: typeof ResultCardImageSchema.Type) => {
  return Match.value(generationPhase(image.status)).pipe(
    Match.when('active', () => {
      return activeNote(image.status);
    }),
    Match.when('ready', Function.constant('Preview not included')),
    Match.whenOr('failed', 'unknown', () => {
      return failureNote(image.status, Option.fromUndefinedOr(image.error));
    }),
    Match.orElse(Function.constant('Not available')),
  );
};

/**
 * The name of an image for a person who cannot see it: bare for a single image, numbered within a group.
 */
export const imageName = ({ count, position }: ResultCardPlace) => {
  if (count === 1) {
    return 'Generated image';
  }

  return `Generated image ${position} of ${count}`;
};

/**
 * The accessible name of a button of an image: its label, and in a group which image it belongs to. The name contains
 * the visible label.
 */
export const actionName = (label: string, { count, position }: ResultCardPlace) => {
  if (count === 1) {
    return label;
  }

  return `${label} image ${position}`;
};
