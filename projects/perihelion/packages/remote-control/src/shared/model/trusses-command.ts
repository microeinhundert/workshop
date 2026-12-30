// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { Level } from '#src/shared/model/desk-measures.ts';
import { between } from '#src/shared/model/measure-range.ts';

/**
 * A truss's height, metres from the hall floor to its centre, 0 to 30.
 */
export const TrussHeight = Schema.Finite.check(between(0, 30)).pipe(Schema.brand('TrussHeight'));

/**
 * A truss's tilt, degrees about the stage plan's z axis, -45 to 45: positive raises its end on the audience's right.
 */
export const TrussTiltDegrees = Schema.Finite.check(between(-45, 45)).pipe(Schema.brand('TrussTiltDegrees'));

/**
 * How many motorised Rails hang over the stage, 0 to 6 from the audience's left.
 */
export const RAIL_COUNT = 7;

/**
 * How many Flown battens hang over the audience, 0 to 19 in the Rig's order.
 */
export const FLOWN_BATTEN_COUNT = 20;

/**
 * Where a Rail hangs, each field left out where it is not programmed: its centre's height in metres and its tilt in
 * degrees. A Rail stands on the deck and travels nowhere, so it takes no travel. The Fixtures it carries move with it.
 */
export const RailParameters = Schema.Struct({
  height: TrussHeight.annotate({
    description: 'The height of its centre above the hall floor, metres. Its hoists take it there at up to 0.467 metres a second.',
  }).pipe(Schema.optionalKey),
  tilt: TrussTiltDegrees.annotate({
    description: 'Its tilt, degrees. Positive raises the end on the audience’s right.',
  }).pipe(Schema.optionalKey),
});

/**
 * Where a Rail hangs.
 */
export type RailParameters = typeof RailParameters.Type;

/**
 * Where a Flown batten hangs, each field left out where it is not programmed: its
 * centre's height in metres, its tilt in degrees, and how far it has come down toward
 * the audience, 0 (flown out) to 1 (low trim). The Fixtures it carries move with it.
 */
export const FlownParameters = Schema.Struct({
  ...RailParameters.fields,
  travel: Level.annotate({
    description: 'How far a Flown batten has come down toward the audience: 0 is flown out, 1 is its low trim. A Rail takes none.',
  }).pipe(Schema.optionalKey),
});

/**
 * Where a Flown batten hangs.
 */
export type FlownParameters = typeof FlownParameters.Type;

/**
 * A Rail, 0 to 6 from the audience's left.
 */
export const RailIndex = Schema.Int.check(between(0, RAIL_COUNT - 1)).pipe(Schema.brand('RailIndex'));

/**
 * A Rail, 0 to 6.
 */
export type RailIndex = typeof RailIndex.Type;

/**
 * A Flown batten, 0 to 19 in the Rig's order.
 */
export const FlownIndex = Schema.Int.check(between(0, FLOWN_BATTEN_COUNT - 1)).pipe(Schema.brand('FlownIndex'));

/**
 * A Flown batten, 0 to 19.
 */
export type FlownIndex = typeof FlownIndex.Type;

/**
 * A Rail to program and with what.
 */
export const RailEntry = Schema.Struct({
  index: RailIndex.annotate({
    default: RailIndex.make(0),
    description: 'The Rail, counted from the audience’s left. Always give it: an entry without one programs the first Rail.',
  }),
  parameters: RailParameters.annotate({
    description: 'Where the Rail hangs.',
  }),
});

/**
 * A Flown batten to program and with what.
 */
export const FlownEntry = Schema.Struct({
  index: FlownIndex.annotate({
    default: FlownIndex.make(0),
    description: 'The Flown batten, bank by bank from the one nearest the Stage; in a bank from the centre out, the audience’s left before its right. Always give it: an entry without one programs the first Flown batten.',
  }),
  parameters: FlownParameters.annotate({
    description: 'Where the Flown batten hangs.',
  }),
});

/**
 * What to program on the Rails and the Flown battens (`setTrusses`), each list's entries applied in order.
 */
export const TrussesCommand = Schema.Struct({
  flown: Schema.Array(FlownEntry).annotate({
    description: 'The Flown battens to program, applied in order: a later entry wins where two name the same one.',
  }),
  rails: Schema.Array(RailEntry).annotate({
    description: 'The Rails to program, applied in order: a later entry wins where two name the same one.',
  }),
});

/**
 * What to program on the Rails and the Flown battens.
 */
export type TrussesCommand = typeof TrussesCommand.Type;
