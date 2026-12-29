// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { Degrees, Level } from '#src/shared/model/desk-measures.ts';
import { between } from '#src/shared/model/measure-range.ts';

/**
 * How long one pass of a phaser takes, beats, 0.0625 to 512.
 */
export const PassBeats = Schema.Finite.check(between(0.0625, 512)).pipe(Schema.brand('PassBeats'));

/**
 * How much of a pass a step takes beside the others, 0.01 to 100.
 */
export const StepWidth = Schema.Finite.check(between(0.01, 100)).pipe(Schema.brand('StepWidth'));

/**
 * The fewest steps of a phaser: with one it would stand still.
 */
const FEWEST_STEPS = 2;

/**
 * The most steps of a phaser.
 */
const MOST_STEPS = 16;

/**
 * The most phases of a phaser: the first place's and the last's.
 */
const MOST_PHASES = 2;

/**
 * How much of the pass a step takes.
 */
const width = StepWidth.annotate({
  default: StepWidth.make(1),
  description: 'How much of the pass the step takes beside the others: one of 2 lasts twice as long as one of 1.',
}).pipe(Schema.optionalKey);

/**
 * The share of a step in which the channel goes over from the one before it.
 */
const transition = Level.annotate({
  default: Level.make(1),
  description: 'The share of the step in which the channel goes over from the step before it: 0 snaps to it, 1 takes the whole step.',
}).pipe(Schema.optionalKey);

/**
 * What a step of a phaser gives.
 */
const SHOWN = 'What the channel shows at the step.';

/**
 * A step a channel goes over to from the step before it.
 */
export const blendingStep = <Value extends Schema.Top>(value: Value) => {
  return Schema.Struct({
    transition,
    value: value.annotate({
      description: SHOWN,
    }),
    width,
  });
};

/**
 * A step of a swing, which adds to what the channel shows.
 */
export const swingStep = <Value extends Schema.Top>(value: Value) => {
  return Schema.Struct({
    transition,
    value: value.annotate({
      description: 'What the step adds to the channel, in its unit.',
    }),
    width,
  });
};

/**
 * A step a channel snaps to, as a wheel does from gobo to gobo.
 */
export const snappingStep = <Value extends Schema.Top>(value: Value) => {
  return Schema.Struct({
    value: value.annotate({
      description: SHOWN,
    }),
    width,
  });
};

/**
 * The phases of a phaser whose places run one behind another.
 */
const SPREAD_PHASES = Schema.Array(Degrees)
  .check(Schema.isMaxLength(MOST_PHASES))
  .annotate({
    description: 'How far each place runs behind the clock, degrees, a pass being 360: one for all, or the first place’s and the last’s, the others spread between them. `[0, 360]` sends one pass along the selection. Left out, all run together.',
  })
  .pipe(Schema.optionalKey);

/**
 * The phase of a phaser that moves one picture, which has no places to spread.
 */
export const PICTURE_PHASE = Schema.Array(Degrees)
  .check(Schema.isMaxLength(1))
  .annotate({
    description: 'How far it runs behind the clock, degrees, a pass being 360: one number, 0 where left out.',
  })
  .pipe(Schema.optionalKey);

/**
 * A phaser through steps: a channel's walk through them, over and over, in time with
 * the show's clock, so a jump, a pause and the rate of the transport move it with the
 * show. Its phases spread over the places of a selection unless it is given others.
 */
export const phaserThrough = <Step extends Schema.Top>(step: Step, phases = SPREAD_PHASES) => {
  return Schema.Struct({
    beats: PassBeats.annotate({
      default: PassBeats.make(4),
      description: 'How long one pass through the steps takes, beats.',
    }).pipe(Schema.optionalKey),
    phases,
    steps: Schema.Array(step).check(Schema.isMinLength(FEWEST_STEPS), Schema.isMaxLength(MOST_STEPS)).annotate({
      description: 'What the channel walks through, in order; after the last it goes on with the first.',
    }),
  });
};
