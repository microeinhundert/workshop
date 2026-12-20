import { Schema } from 'effect';

import { Level, TrussHeight, TrussTiltDegrees } from '#src/shared/model/desk-measures.ts';

/**
 * How many motorised Rails hang over the stage, 0 to 6 from the audience's left.
 */
export const RAIL_COUNT = 7;

/**
 * How many Flown battens hang over the audience, 0 to 19 in the Rig's order.
 */
export const FLOWN_BATTEN_COUNT = 20;

/**
 * Where a truss hangs, each field left out where it is not programmed: its centre's height in metres, its tilt in
 * degrees, and how far a Flown batten has come down toward the audience, 0 (flown out) to 1 (low trim), which a Rail
 * ignores. The Fixtures it carries move with it.
 */
export const TrussParameters = Schema.Struct({
  height: Schema.optionalKey(TrussHeight),
  tilt: Schema.optionalKey(TrussTiltDegrees),
  travel: Schema.optionalKey(Level),
});

/**
 * Where a truss hangs.
 */
export type TrussParameters = typeof TrussParameters.Type;

/**
 * A Rail, 0 to 6 from the audience's left.
 */
export const RailIndex = Schema.Int.check(
  Schema.isBetween({
    maximum: RAIL_COUNT - 1,
    minimum: 0,
  }),
).pipe(Schema.brand('RailIndex'));

/**
 * A Rail, 0 to 6.
 */
export type RailIndex = typeof RailIndex.Type;

/**
 * A Flown batten, 0 to 19 in the Rig's order.
 */
export const FlownIndex = Schema.Int.check(
  Schema.isBetween({
    maximum: FLOWN_BATTEN_COUNT - 1,
    minimum: 0,
  }),
).pipe(Schema.brand('FlownIndex'));

/**
 * A Flown batten, 0 to 19.
 */
export type FlownIndex = typeof FlownIndex.Type;

/**
 * A Rail to program and with what.
 */
export const RailEntry = Schema.Struct({
  index: RailIndex,
  parameters: TrussParameters,
});

/**
 * A Flown batten to program and with what.
 */
export const FlownEntry = Schema.Struct({
  index: FlownIndex,
  parameters: TrussParameters,
});

/**
 * What to program on the Rails and the Flown battens (`setTrusses`), each list's entries applied in order.
 */
export const TrussesCommand = Schema.Struct({
  flown: Schema.Array(FlownEntry),
  rails: Schema.Array(RailEntry),
});

/**
 * What to program on the Rails and the Flown battens.
 */
export type TrussesCommand = typeof TrussesCommand.Type;
