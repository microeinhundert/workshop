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
 * `FPerihelionTrusses`, the command of `SetTrusses`, whose entries (`FPerihelionTruss`) carry a plain index.
 */
export const WireTrusses = Schema.Struct({
  flown: Schema.Array(
    FlownEntry.mapFields(
      Struct.evolve({
        parameters: Function.constant(WireFlownParameters),
      }),
    ).pipe(
      Schema.encodeKeys({
        index: 'Index',
        parameters: 'Parameters',
      }),
    ),
  ),
  rails: Schema.Array(
    RailEntry.mapFields(
      Struct.evolve({
        parameters: Function.constant(WireRailParameters),
      }),
    ).pipe(
      Schema.encodeKeys({
        index: 'Index',
        parameters: 'Parameters',
      }),
    ),
  ),
}).pipe(
  Schema.encodeKeys({
    flown: 'Flown',
    rails: 'Rails',
  }),
);
