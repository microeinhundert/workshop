import { Predicate, Schema } from 'effect';

import { Degrees, Level } from '#src/shared/model/desk-measures.ts';
import { LightColour } from '#src/shared/model/light-colour.ts';
import { between } from '#src/shared/model/measure-range.ts';

/**
 * How many laser projectors the Rig carries, 0 to 25: the low pair, the wing pair and the upper pair, each left before
 * right, then the two in each of the ten gap columns from the audience's left, lower before upper.
 */
export const LASER_COUNT = 26;

/**
 * How many gap columns stand between the backdrop's wings, 0 to 9 from the audience's left, two projectors in each.
 */
export const GAP_COLUMN_COUNT = 10;

/**
 * The figure a laser projector's scanners draw: a line across its box (a sheet of light, a wave where the box has a
 * height, a fan where it is drawn as beams), or the ellipse that fills it (a tunnel, or a cone of beams).
 */
export const LaserPattern = Schema.Literals(['line', 'circle']);

/**
 * How many separate beams a laser's figure is drawn as, 1 to 48, or 0 to scan it whole.
 */
export const LaserBeamCount = Schema.Int.check(between(0, 48)).pipe(Schema.brand('LaserBeamCount'));

/**
 * Where the centre of a laser's figure lies in the scan field, degrees off the projector's axis, -25 to 25: positive to
 * the audience's right, or up.
 */
export const ScanOffset = Schema.Finite.check(between(-25, 25)).pipe(Schema.brand('ScanOffset'));

/**
 * The width or the height of a laser's figure, degrees of the scan field, 0 to 50.
 */
export const ScanSize = Schema.Finite.check(between(0, 50)).pipe(Schema.brand('ScanSize'));

/**
 * The laser look an answer Cue calls: a ceiling of sheets over the audience, fans that part from the centre line, none,
 * or tunnels toward the audience.
 */
export const LaserCue = Schema.Literals(['sheet', 'split', 'off', 'orbit']);

/**
 * The laser projectors' banks: the low pair, the wing pair, the upper pair and the gap columns' twenty.
 */
export const LaserBank = Schema.Literals(['low', 'wing', 'upper', 'gaps']);

/**
 * One of the laser projectors' banks.
 */
export type LaserBank = typeof LaserBank.Type;

/**
 * A laser projector's look to program, each field left out where it is not programmed: its figure (`pattern`) and how
 * many `beams` it is drawn as; where its centre lies (`pan`, `tilt`), its size (`width`, `height`) and its turn
 * (`roll`); the share of it lit at once (`fill`) and its movement in degrees (`phase`); its colour and output level.
 */
export const LaserParameters = Schema.Struct({
  beams: Schema.optionalKey(LaserBeamCount),
  color: Schema.optionalKey(LightColour),
  fill: Schema.optionalKey(Level),
  height: Schema.optionalKey(ScanSize),
  level: Schema.optionalKey(Level),
  pan: Schema.optionalKey(ScanOffset),
  pattern: Schema.optionalKey(LaserPattern),
  phase: Schema.optionalKey(Degrees),
  roll: Schema.optionalKey(Degrees),
  tilt: Schema.optionalKey(ScanOffset),
  width: Schema.optionalKey(ScanSize),
});

/**
 * A laser projector's look to program.
 */
export type LaserParameters = typeof LaserParameters.Type;

/**
 * A laser projector, 0 to 25: the low pair, the wing pair and the upper pair, each left before right, then the gap
 * columns' from the audience's left, lower before upper.
 */
export const LaserIndex = Schema.Int.check(between(0, LASER_COUNT - 1)).pipe(Schema.brand('LaserIndex'));

/**
 * A laser projector, 0 to 25.
 */
export type LaserIndex = typeof LaserIndex.Type;

/**
 * A gap column, 0 to 9 from the audience's left: its two projectors.
 */
export const GapColumn = Schema.Int.check(between(0, GAP_COLUMN_COUNT - 1)).pipe(Schema.brand('GapColumn'));

/**
 * A gap column, 0 to 9.
 */
export type GapColumn = typeof GapColumn.Type;

/**
 * How an entry names its projectors.
 */
interface LaserNaming {
  readonly bank?: LaserBank;
  readonly gap?: GapColumn;
  readonly index?: LaserIndex;
}

/**
 * Whether a gap column comes in a bank that holds it, or why not: only the bank `gaps` holds the gap columns.
 */
const gapRefusal = ({ bank, gap }: LaserNaming) => {
  if (Predicate.isUndefined(gap) || Predicate.isUndefined(bank)) {
    return true;
  }

  if (bank !== 'gaps') {
    return {
      issue: `gap ${gap} names a gap column, whose projectors are in the bank gaps, not ${bank}`,
      path: ['gap'],
    };
  }

  return true;
};

/**
 * Whether an entry names its projectors one way the stage reads as written, or why not: an index the stage ignores
 * beside a bank or a gap, no name at all (which the stage reads as projector 0), or a gap column in a bank that holds
 * none.
 */
const namingRefusal = (entry: LaserNaming) => {
  const isGrouped = Predicate.isNotUndefined(entry.bank) || Predicate.isNotUndefined(entry.gap);
  const isIndexed = Predicate.isNotUndefined(entry.index);

  if (isIndexed && isGrouped) {
    return {
      issue: 'an index names one projector, so it comes without a bank or a gap',
      path: ['index'],
    };
  }

  if (isIndexed) {
    return true;
  }

  if (!isGrouped) {
    return {
      issue: 'name the projectors by an index, a bank or a gap column',
      path: ['index'],
    };
  }

  return gapRefusal(entry);
};

/**
 * Laser projectors to program and with what: one by its index, every projector of a bank, or the two of a gap column
 * (with the bank `gaps` or none).
 */
export const LaserEntry = Schema.Struct({
  bank: Schema.optionalKey(LaserBank),
  gap: Schema.optionalKey(GapColumn),
  index: Schema.optionalKey(LaserIndex),
  parameters: LaserParameters,
}).check(Schema.makeFilter(namingRefusal));

/**
 * Laser projectors to program and with what.
 */
export type LaserEntry = typeof LaserEntry.Type;

/**
 * What to program on some or all laser projectors (`setLasers`), the entries applied in order.
 */
export const LasersCommand = Schema.Struct({
  lasers: Schema.Array(LaserEntry),
});

/**
 * What to program on some or all laser projectors.
 */
export type LasersCommand = typeof LasersCommand.Type;
