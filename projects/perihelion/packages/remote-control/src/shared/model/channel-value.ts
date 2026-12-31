// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Array, Predicate, Schema } from 'effect';

import type { SwungMeasure } from '#src/shared/model/channel-measures.ts';
import { blendingStep, phaserThrough, snappingStep, swingStep } from '#src/shared/model/phaser.ts';
import { StageColour } from '#src/shared/model/stage-colour.ts';

/**
 * The most values of a spread.
 */
const MOST_VALUES = 32;

/**
 * What every channel takes in place of a single value, as far as the check of the whole reads it.
 */
interface Programmed {
  readonly phaser?: unknown;
  readonly swing?: unknown;
  readonly values?: readonly unknown[];
}

/**
 * The check that what a command sets a channel to is one the stage takes: not values beside a phaser,
 * and not nothing at all, which is refused with `taken`, what the channel's kind takes.
 */
const programmedAs = (taken: string) => {
  return Schema.makeFilter(({ phaser, swing, values }: Programmed) => {
    if (Predicate.isNotUndefined(values) && Predicate.isNotUndefined(phaser)) {
      return {
        issue: 'a channel takes values or a phaser, not both',
        path: ['phaser'],
      };
    }

    return Array.some([phaser, swing, values], Predicate.isNotUndefined) || taken;
  });
};

/**
 * The check of what a channel of numbers is set to.
 */
export const PROGRAMMED_NUMBERS = programmedAs('a channel takes values, a phaser or a swing');

/**
 * The check of what a channel of whole numbers is set to.
 */
export const PROGRAMMED_COUNTS = programmedAs('a channel of whole numbers takes values or a phaser');

/**
 * The values of a spread, one at least.
 */
const spreadOf = <Value extends Schema.Top>(value: Value) => {
  return Schema.Array(value)
    .check(Schema.isMinLength(1), Schema.isMaxLength(MOST_VALUES))
    .annotate({
      description: 'The values spread across the selection, the first at the first place and the last at the last; one is the same at every place.',
    })
    .pipe(Schema.optionalKey);
};

/**
 * Whether a spread is stepped.
 */
const isStepped = Schema.Boolean.annotate({
  default: false,
  description: 'Whether each place takes one of the values as it is, the places shared out among them in order. Otherwise the values blend into each other.',
}).pipe(Schema.optionalKey);

/**
 * What a phaser is to a channel.
 */
export const PHASER = 'The phaser the channel runs through, in place of values.';

/**
 * What a channel of numbers takes in place of a single value.
 */
const programmedNumbers = <Measure extends Schema.Top>({ measure, swing }: SwungMeasure<Measure>) => {
  return Schema.Struct({
    isStepped,
    phaser: phaserThrough(blendingStep(measure))
      .annotate({
        description: PHASER,
      })
      .pipe(Schema.optionalKey),
    swing: phaserThrough(swingStep(swing))
      .annotate({
        description:
          'A phaser whose steps are added to what the channel shows without it: the values or the phaser beside it, or what it had, which is playback’s where nothing is programmed. The sum stays within the channel’s range. It ends when the channel is set without one.',
      })
      .pipe(Schema.optionalKey),
    values: spreadOf(measure),
  }).check(PROGRAMMED_NUMBERS);
};

/**
 * What a channel of whole numbers takes in place of a single value: there is
 * nothing between two gobos, so its spread is stepped and its phaser snaps.
 */
const programmedCounts = <Measure extends Schema.Top>(measure: Measure) => {
  return Schema.Struct({
    phaser: phaserThrough(snappingStep(measure))
      .annotate({
        description: PHASER,
      })
      .pipe(Schema.optionalKey),
    values: spreadOf(measure),
  }).check(PROGRAMMED_COUNTS);
};

/**
 * What a channel of colour takes in place of a single colour.
 */
const ProgrammedColours = Schema.Struct({
  isStepped,
  phaser: phaserThrough(blendingStep(StageColour))
    .annotate({
      description: PHASER,
    })
    .pipe(Schema.optionalKey),
  values: spreadOf(StageColour),
}).check(programmedAs('a channel of colour takes values or a phaser'));

/**
 * What a command sets a channel of numbers to: a value for the whole selection, or a spread, a phaser or a swing.
 */
export const numbersOf = <Measure extends Schema.Top>(swung: SwungMeasure<Measure>) => {
  return Schema.Union([swung.measure, programmedNumbers(swung)], {
    mode: 'oneOf',
  });
};

/**
 * What a command sets a channel of whole numbers to: a value for the whole selection, or a spread or a phaser.
 */
export const countsOf = <Measure extends Schema.Top>(measure: Measure) => {
  return Schema.Union([measure, programmedCounts(measure)], {
    mode: 'oneOf',
  });
};

/**
 * What a command sets a channel of colour to: a colour for the whole selection, or a spread or a phaser.
 */
export const ChannelColour = Schema.Union([StageColour, ProgrammedColours], {
  mode: 'oneOf',
});

/**
 * What a command sets a channel of colour to.
 */
export type ChannelColour = typeof ChannelColour.Type;
