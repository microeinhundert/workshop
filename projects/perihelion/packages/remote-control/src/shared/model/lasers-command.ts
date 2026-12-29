// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Predicate, Schema } from 'effect';

import { ANGLE, LEVEL, SCAN_OFFSET, SCAN_SIZE } from '#src/shared/model/channel-measures.ts';
import { ChannelColour, countsOf, numbersOf } from '#src/shared/model/channel-value.ts';
import { LaserBeamCount } from '#src/shared/model/laser-measures.ts';
import { between } from '#src/shared/model/measure-range.ts';
import { selectionOver } from '#src/shared/model/selection.ts';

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
 * The laser projectors' banks: the low pair, the wing pair, the upper pair and the gap columns' twenty.
 */
export const LaserBank = Schema.Literals(['low', 'wing', 'upper', 'gaps']);

/**
 * One of the laser projectors' banks.
 */
export type LaserBank = typeof LaserBank.Type;

/**
 * A laser projector's look to program, each field left out where it is not programmed: its figure, where that lies in
 * the scan field and how large, how it moves, and its light.
 */
export const LaserParameters = Schema.Struct({
  beams: countsOf(LaserBeamCount)
    .annotate({
      description: 'How many separate beams the figure is drawn as, spread evenly along it. 0 scans it whole: a line is then a sheet of light and a circle a tunnel.',
    })
    .pipe(Schema.optionalKey),
  color: ChannelColour.annotate({
    description: 'The colour: each channel drives the projector’s red, green or blue diode. At the same power green looks five times as bright as red.',
  }).pipe(Schema.optionalKey),
  fill: numbersOf(LEVEL)
    .annotate({
      description: 'The share of the figure lit at once. Under 1 a lit stretch runs along the figure with the phase, a chase where it is drawn as beams.',
    })
    .pipe(Schema.optionalKey),
  height: numbersOf(SCAN_SIZE)
    .annotate({
      description: 'The figure’s height, degrees of the scan field. It bends a line into a wave of one and a half lengths.',
    })
    .pipe(Schema.optionalKey),
  level: numbersOf(LEVEL)
    .annotate({
      description: 'The output: 0 is dark, 1 is full. Whatever the figure, it shares one beam’s light, so a single beam is the brightest and a wide sheet the faintest.',
    })
    .pipe(Schema.optionalKey),
  pan: numbersOf(SCAN_OFFSET)
    .annotate({
      description: 'Where the figure’s centre lies across the scan field, degrees off the projector’s axis. Positive is to the audience’s right.',
    })
    .pipe(Schema.optionalKey),
  pattern: LaserPattern.annotate({
    description: 'The figure: a line from the left edge of its box to the right, or the ellipse that fills the box.',
  }).pipe(Schema.optionalKey),
  phase: numbersOf(ANGLE)
    .annotate({
      description: 'The figure’s movement, degrees. A turn of 360 sends a wave on by its length, a circle round once and a lit stretch once along the figure.',
    })
    .pipe(Schema.optionalKey),
  roll: numbersOf(ANGLE)
    .annotate({
      description: 'The figure’s turn about its centre, degrees. Positive raises its end on the audience’s right; 90 stands a sheet upright.',
    })
    .pipe(Schema.optionalKey),
  tilt: numbersOf(SCAN_OFFSET)
    .annotate({
      description: 'Where the figure’s centre lies up the scan field, degrees off the projector’s axis. Positive is up.',
    })
    .pipe(Schema.optionalKey),
  width: numbersOf(SCAN_SIZE)
    .annotate({
      description: 'The figure’s width, degrees of the scan field.',
    })
    .pipe(Schema.optionalKey),
});

/**
 * A laser projector's look to program.
 */
export type LaserParameters = typeof LaserParameters.Type;

/**
 * A laser projector, 0 to 25: the low pair, the wing pair and the upper pair, each left
 * before right, then the gap columns' from the audience's left, lower before upper.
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
 * Which of the projectors an entry names it programs, and the place each has.
 * It counts to 20, the projectors of the largest bank, the gap columns'.
 */
export const LaserSelection = selectionOver(GAP_COLUMN_COUNT * 2);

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
 * Whether an entry names its projectors one way the stage reads as written, or why
 * not: an index the stage ignores beside a bank or a gap, no name at all (which
 * the stage reads as projector 0), or a gap column in a bank that holds none.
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
 * Laser projectors to program and with what: one by its index, every projector
 * of a bank, or the two of a gap column (with the bank `gaps` or none).
 */
export const LaserEntry = Schema.Struct({
  bank: LaserBank.annotate({
    description: 'A whole bank of projectors, in place of an index.',
  }).pipe(Schema.optionalKey),
  gap: GapColumn.annotate({
    description: 'The two projectors of one gap column, counted from the audience’s left, in place of an index. With a bank it takes `Gaps` alone.',
  }).pipe(Schema.optionalKey),
  index: LaserIndex.annotate({
    description: 'One projector: the low pair (0 and 1), the wing pair (2 and 3) and the upper pair (4 and 5), each left before right, then two a gap column from the audience’s left, lower before upper. It comes without a bank or a gap.',
  }).pipe(Schema.optionalKey),
  parameters: LaserParameters.annotate({
    description: 'What to program on the projectors named.',
  }),
  selection: LaserSelection.annotate({
    description: 'Which of the projectors named to program, and in which places a spread or a phaser counts them. Left out, all of them, each in a place of its own.',
  }).pipe(Schema.optionalKey),
}).check(Schema.makeFilter(namingRefusal));

/**
 * Laser projectors to program and with what.
 */
export type LaserEntry = typeof LaserEntry.Type;

/**
 * What to program on some or all laser projectors (`setLasers`), the entries applied in order.
 */
export const LasersCommand = Schema.Struct({
  lasers: Schema.Array(LaserEntry).annotate({
    description: 'The projectors to program and with what, applied in order: a later entry wins where two name the same projector.',
  }),
});

/**
 * What to program on some or all laser projectors.
 */
export type LasersCommand = typeof LasersCommand.Type;
