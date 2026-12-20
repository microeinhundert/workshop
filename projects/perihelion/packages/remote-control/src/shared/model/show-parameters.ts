import { Schema } from 'effect';

import { LightColour } from '#src/shared/model/light-colour.ts';
import { ActIndex, NonNegative, ShowSeconds, UnitInterval } from '#src/shared/model/show-measures.ts';

/**
 * A row of the original's answers table, one per Phrase of the Score: 0 to 11.
 */
const AnswerRow = Schema.Int.check(
  Schema.isBetween({
    maximum: 11,
    minimum: 0,
  }),
);

/**
 * A motif of the LED wall that an answer Cue shows: 1 to 6.
 */
const LedMotif = Schema.Int.check(
  Schema.isBetween({
    maximum: 6,
    minimum: 1,
  }),
);

/**
 * The whole state of the Show at one moment (`SetShow`), as the original's `show(t)` computes it: the clock (seconds,
 * beat, Act, the kick `hit`), the answer Cue (its row, mix, LED motif, backdrop gain and gel), the Act's palette (ice
 * and violet), the pyrotechnics (age, envelope, what burns and flies), the wings and clouds, and whether the Solo set
 * is shown alone. The stage still aims, colours and dims every Fixture from it as the Score does.
 */
export const ShowParameters = Schema.Struct({
  act: ActIndex,
  answer: AnswerRow,
  areSparksVisible: Schema.Boolean,
  areWingsVisible: Schema.Boolean,
  beat: NonNegative,
  cloudMask: NonNegative,
  cueDim: UnitInterval,
  cueLook: LedMotif,
  cueMix: UnitInterval,
  fire: UnitInterval,
  gel: LightColour,
  hit: UnitInterval,
  ice: LightColour,
  isIsolated: Schema.Boolean,
  isPyroBurning: Schema.Boolean,
  pyroAge: NonNegative,
  seconds: ShowSeconds,
  violet: LightColour,
});

/**
 * The whole state of the Show at one moment.
 */
export type ShowParameters = typeof ShowParameters.Type;
