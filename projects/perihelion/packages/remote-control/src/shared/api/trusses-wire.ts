import { Function, Schema, Struct } from 'effect';

import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { Level } from '#src/shared/model/desk-measures.ts';
import { FlownEntry, FlownParameters, RailEntry, RailParameters, TrussHeight, TrussTiltDegrees } from '#src/shared/model/trusses-command.ts';

/**
 * `FPerihelionTrussParameters` of a Flown batten, where it hangs.
 */
const WireFlownParameters = FlownParameters.mapFields(
  Struct.evolve({
    height: Function.constant(deskOptional('Height', TrussHeight)),
    tilt: Function.constant(deskOptional('Tilt', TrussTiltDegrees)),
    travel: Function.constant(deskOptional('Travel', Level)),
  }),
).pipe(
  Schema.encodeKeys({
    height: 'Height',
    tilt: 'Tilt',
    travel: 'Travel',
  }),
);

/**
 * `FPerihelionTrussParameters` of a Rail, where it hangs: the stage refuses a Rail's
 * travel, so it is never written (and an echo's empty `Travel` is passed over).
 */
const WireRailParameters = RailParameters.mapFields(
  Struct.evolve({
    height: Function.constant(deskOptional('Height', TrussHeight)),
    tilt: Function.constant(deskOptional('Tilt', TrussTiltDegrees)),
  }),
).pipe(
  Schema.encodeKeys({
    height: 'Height',
    tilt: 'Tilt',
  }),
);

/**
 * `FPerihelionTruss` of a Flown batten, which carries a plain index.
 */
export const WireFlownEntry = FlownEntry.mapFields(
  Struct.evolve({
    parameters: Function.constant(WireFlownParameters),
  }),
).pipe(
  Schema.encodeKeys({
    index: 'Index',
    parameters: 'Parameters',
  }),
);

/**
 * `FPerihelionTruss` of a Rail, which carries a plain index.
 */
export const WireRailEntry = RailEntry.mapFields(
  Struct.evolve({
    parameters: Function.constant(WireRailParameters),
  }),
).pipe(
  Schema.encodeKeys({
    index: 'Index',
    parameters: 'Parameters',
  }),
);

/**
 * `FPerihelionTrusses`, the command of `SetTrusses`.
 */
export const WireTrusses = Schema.Struct({
  flown: Schema.Array(WireFlownEntry),
  rails: Schema.Array(WireRailEntry),
}).pipe(
  Schema.encodeKeys({
    flown: 'Flown',
    rails: 'Rails',
  }),
);
