// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Predicate, Schema } from 'effect';

import { Level } from '#src/shared/model/desk-measures.ts';
import { between } from '#src/shared/model/measure-range.ts';
import { StageColour } from '#src/shared/model/stage-colour.ts';

/**
 * How many strobes the field under the roof holds, 0 to 55: row by row from the stage, each row from house left.
 */
export const STROBE_COUNT = 56;

/**
 * How many rows the field has, 0 at the stage to 7 at the back of the hall.
 */
export const STROBE_ROW_COUNT = 8;

/**
 * How many columns the field has, 0 at house left to 6 at house right.
 */
export const STROBE_COLUMN_COUNT = 7;

/**
 * What a strobe does with its light: it burns, it flashes at its rate (once where the rate is 0), or it flashes at
 * moments of its own, so that a share of the field is lit at once.
 */
export const StrobeMode = Schema.Literals(['steady', 'flash', 'sparkle']);

/**
 * Which of the twelve segments of a strobe's white bar are lit,
 * a bit each, 0 to 4095, the lowest bit its house left end's.
 */
export const StrobeSegments = Schema.Int.check(between(0, 4095)).pipe(Schema.brand('StrobeSegments'));

/**
 * How often a strobe flashes, flashes a second, 0 (once) to 3, the most the limit on flicker plays.
 */
export const FlashRate = Schema.Finite.check(between(0, 3)).pipe(Schema.brand('FlashRate'));

/**
 * How long a flash holds its full light, seconds, 0.007 to 0.65.
 */
export const FlashSeconds = Schema.Finite.check(between(0.007, 0.65)).pipe(Schema.brand('FlashSeconds'));

/**
 * How long a flash's light takes to die away after it, seconds, 0 to 1.
 */
export const TailSeconds = Schema.Finite.check(between(0, 1)).pipe(Schema.brand('TailSeconds'));

/**
 * How much later the last row or column of the field flashes than
 * the first, beats, -4 to 4: a chase, and under 0 the other way.
 */
export const ChaseSpread = Schema.Finite.check(between(-4, 4)).pipe(Schema.brand('ChaseSpread'));

/**
 * The share of the field a sparkle lights at once, 0 to 0.05.
 */
export const SparkleDensity = Schema.Finite.check(between(0, 0.05)).pipe(Schema.brand('SparkleDensity'));

/**
 * What to program on a strobe, each field left out where it is not programmed:
 * the light of its bar and its plates of colour, and how it flashes.
 */
export const StrobeParameters = Schema.Struct({
  color: StageColour.annotate({
    description: 'The colour of the plates. The bar is white.',
  }).pipe(Schema.optionalKey),
  density: SparkleDensity.annotate({
    description: 'The share of the field a `Sparkle` lights at once.',
  }).pipe(Schema.optionalKey),
  flashSeconds: FlashSeconds.annotate({
    description: 'How long a flash holds its full light, seconds.',
  }).pipe(Schema.optionalKey),
  intensity: Level.annotate({
    description: 'The dimmer of the white bar: 0 is dark, 1 is full. The light goes by its square, as a head’s does.',
  }).pipe(Schema.optionalKey),
  mode: StrobeMode.annotate({
    description: 'What the strobe does with its light. Setting it starts the flashes at that moment, also where it had the mode already: `Flash` sent again with a rate of 0 strikes another.',
  }).pipe(Schema.optionalKey),
  plates: Level.annotate({
    description: 'The dimmer of the two plates of colour beside the bar, by the same curve.',
  }).pipe(Schema.optionalKey),
  rate: FlashRate.annotate({
    description: 'How often a `Flash` repeats, flashes a second. 0 flashes once.',
  }).pipe(Schema.optionalKey),
  segments: StrobeSegments.annotate({
    description: 'Which of the bar’s twelve segments are lit, a bit each, the lowest bit the end on the audience’s left. 4095 lights all twelve.',
  }).pipe(Schema.optionalKey),
  spreadAcross: ChaseSpread.annotate({
    description: 'How much later the last column flashes than the first, beats: a chase from the audience’s left to its right, and under 0 the other way.',
  }).pipe(Schema.optionalKey),
  spreadAlong: ChaseSpread.annotate({
    description: 'How much later the last row flashes than the first, beats: a chase from the stage to the back of the hall, and under 0 toward the stage.',
  }).pipe(Schema.optionalKey),
  tailSeconds: TailSeconds.annotate({
    description: 'How long the light takes to die away after a flash, seconds.',
  }).pipe(Schema.optionalKey),
});

/**
 * What to program on a strobe.
 */
export type StrobeParameters = typeof StrobeParameters.Type;

/**
 * A strobe, 0 to 55: row by row from the stage, each row from house left.
 */
export const StrobeIndex = Schema.Int.check(between(0, STROBE_COUNT - 1)).pipe(Schema.brand('StrobeIndex'));

/**
 * A strobe, 0 to 55.
 */
export type StrobeIndex = typeof StrobeIndex.Type;

/**
 * A row of the field, 0 at the stage to 7 at the back of the hall: its seven strobes.
 */
export const StrobeRow = Schema.Int.check(between(0, STROBE_ROW_COUNT - 1)).pipe(Schema.brand('StrobeRow'));

/**
 * A row of the field, 0 to 7.
 */
export type StrobeRow = typeof StrobeRow.Type;

/**
 * A column of the field, 0 at house left to 6 at house right: its eight strobes.
 */
export const StrobeColumn = Schema.Int.check(between(0, STROBE_COLUMN_COUNT - 1)).pipe(Schema.brand('StrobeColumn'));

/**
 * A column of the field, 0 to 6.
 */
export type StrobeColumn = typeof StrobeColumn.Type;

/**
 * How an entry names its strobes.
 */
interface StrobeNaming {
  readonly column?: StrobeColumn;
  readonly index?: StrobeIndex;
  readonly row?: StrobeRow;
}

/**
 * Whether an entry names its strobes one way, or why not: the stage refuses an index beside a row or a column.
 */
const namingRefusal = ({ column, index, row }: StrobeNaming) => {
  const isPlaced = Predicate.isNotUndefined(row) || Predicate.isNotUndefined(column);

  if (Predicate.isNotUndefined(index) && isPlaced) {
    return {
      issue: 'an index names one strobe, so it comes without a row or a column',
      path: ['index'],
    };
  }

  return true;
};

/**
 * Strobes to program and with what: one by its index, a row, a column, the one
 * where a row and a column cross, or the whole field where the entry names none.
 */
export const StrobeEntry = Schema.Struct({
  column: StrobeColumn.annotate({
    description: 'The eight strobes of one column, counted from the audience’s left. With a row it names the one where they cross.',
  }).pipe(Schema.optionalKey),
  index: StrobeIndex.annotate({
    description: 'One strobe, counted row by row from the stage, each row from the audience’s left. It comes without a row or a column.',
  }).pipe(Schema.optionalKey),
  parameters: StrobeParameters.annotate({
    description: 'What to program on the strobes named.',
  }),
  row: StrobeRow.annotate({
    description: 'The seven strobes of one row, counted from the stage. Without an index, a row and a column the entry programs the whole field.',
  }).pipe(Schema.optionalKey),
}).check(Schema.makeFilter(namingRefusal));

/**
 * Strobes to program and with what.
 */
export type StrobeEntry = typeof StrobeEntry.Type;

/**
 * What to program on some or all strobes of the field under the roof (`setStrobes`), the entries applied in order.
 */
export const StrobesCommand = Schema.Struct({
  strobes: Schema.Array(StrobeEntry).annotate({
    description: 'The strobes to program and with what, applied in order: a later entry wins where two name the same strobe.',
  }),
});

/**
 * What to program on some or all strobes.
 */
export type StrobesCommand = typeof StrobesCommand.Type;
