// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { Beat } from '#src/shared/model/show-measures.ts';
import { ScoreId } from '#src/shared/model/track-ids.ts';

/**
 * Flashes of a Score that the limit on flicker leaves out, all of the same Clips and after the same others.
 */
export const FlashesOfClips = Schema.Struct({
  beats: Schema.Array(Beat).annotate({
    description: 'The beats of the Show they would have begun on, in the order of time. A light that is switched on, or that answers a sound, begins up to 1/44 s later.',
  }),
  clips: Schema.Array(Schema.String)
    .annotate({
      description:
        'The IDs of the Clips that flash, the one with the most light first: several where they flash at the same moment, or where one light would not flash without each of them. Left out where the light is the performer’s Key light, which is no Clip’s.',
    })
    .pipe(Schema.optionalKey),
  tooSoonAfter: Schema.Array(Schema.String)
    .annotate({
      description: 'The IDs of the other Clips whose flashes they come too soon after. Left out where the Clips flash too often by themselves.',
    })
    .pipe(Schema.optionalKey),
});

/**
 * Flashes of a Score that the limit on flicker leaves out, all of the same Clips and after the same others.
 */
export type FlashesOfClips = typeof FlashesOfClips.Type;

/**
 * Which flashes of the Score that plays the limit on flicker leaves out (`flashesLeftOut`): those of the whole
 * Score, played through from its start with nothing programmed over it and its flashes not softened.
 */
export const FlashesLeftOut = Schema.Struct({
  flashes: Schema.Array(FlashesOfClips)
    .annotate({
      description: 'The flashes, by the Clips they are of. Left out where every flash plays, and while the Stage is looking.',
    })
    .pipe(Schema.optionalKey),
  isLooking: Schema.Boolean.annotate({
    description: 'Whether the Stage is still loading the Score or looking it over. Until it is done, it names no flash.',
  }),
  score: ScoreId.annotate({
    description: 'The ID of the Score. Left out while the built-in Show plays, which keeps to the limit.',
  }).pipe(Schema.optionalKey),
});

/**
 * Which flashes of the Score that plays the limit on flicker leaves out.
 */
export type FlashesLeftOut = typeof FlashesLeftOut.Type;
