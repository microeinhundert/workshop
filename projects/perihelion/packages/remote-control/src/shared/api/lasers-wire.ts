import { Function, Schema, Struct } from 'effect';

import { WireChannelColour, wireCounts, wireNumbers } from '#src/shared/api/channel-wire.ts';
import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { wireSelection } from '#src/shared/api/selection-wire.ts';
import { ANGLE, LEVEL, SCAN_OFFSET, SCAN_SIZE } from '#src/shared/model/channel-measures.ts';
import { LaserBeamCount } from '#src/shared/model/laser-measures.ts';
import { GapColumn, LaserBank, LaserEntry, LaserParameters, LaserPattern, LaserSelection } from '#src/shared/model/lasers-command.ts';

/**
 * `EPerihelionLaserPattern` by the names Remote Control reads and writes.
 */
const WireLaserPattern = Schema.Literals(['Line', 'Circle']).transform(LaserPattern.literals);

/**
 * `EPerihelionLaserBank` by the names Remote Control reads and writes.
 */
export const WireLaserBank = Schema.Literals(['Low', 'Wing', 'Upper', 'Gaps']).transform(LaserBank.literals);

/**
 * `FPerihelionLaserParameters`, a laser projector's look.
 */
const WireLaserParameters = LaserParameters.mapFields(
  Struct.evolve({
    beams: Function.constant(wireCounts(LaserBeamCount)),
    color: Function.constant(WireChannelColour),
    fill: Function.constant(wireNumbers(LEVEL)),
    height: Function.constant(wireNumbers(SCAN_SIZE)),
    level: Function.constant(wireNumbers(LEVEL)),
    pan: Function.constant(wireNumbers(SCAN_OFFSET)),
    pattern: Function.constant(deskOptional('Pattern', WireLaserPattern)),
    phase: Function.constant(wireNumbers(ANGLE)),
    roll: Function.constant(wireNumbers(ANGLE)),
    tilt: Function.constant(wireNumbers(SCAN_OFFSET)),
    width: Function.constant(wireNumbers(SCAN_SIZE)),
  }),
).pipe(
  Schema.encodeKeys({
    beams: 'Beams',
    color: 'Color',
    fill: 'Fill',
    height: 'Height',
    level: 'Level',
    pan: 'Pan',
    pattern: 'Pattern',
    phase: 'Phase',
    roll: 'Roll',
    tilt: 'Tilt',
    width: 'Width',
  }),
);

/**
 * `FPerihelionLaser`, the projectors an entry programs: it carries a plain index, written
 * only where it names the projector, beside the optional bank and gap. It keeps the
 * domain's check of how it names its projectors, which reads the same type on both sides.
 */
export const WireLaserEntry = LaserEntry.mapFields(
  Struct.evolve({
    bank: Function.constant(deskOptional('Bank', WireLaserBank)),
    gap: Function.constant(deskOptional('Gap', GapColumn)),
    parameters: Function.constant(WireLaserParameters),
    selection: Function.constant(Schema.optionalKey(wireSelection(LaserSelection))),
  }),
  {
    unsafePreserveChecks: true,
  },
).pipe(
  Schema.encodeKeys({
    bank: 'Bank',
    gap: 'Gap',
    index: 'Index',
    parameters: 'Parameters',
    selection: 'Selection',
  }),
);

/**
 * `FPerihelionLasers`, the command of `SetLasers`.
 */
export const WireLasers = Schema.Struct({
  lasers: Schema.Array(WireLaserEntry),
}).pipe(
  Schema.encodeKeys({
    lasers: 'Lasers',
  }),
);
