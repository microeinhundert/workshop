import { Schema } from 'effect';

import { BeamDegrees, Level, PanDegrees, TiltDegrees } from '#src/shared/model/desk-measures.ts';
import { LightColour } from '#src/shared/model/light-colour.ts';

/**
 * How many Fixtures the Rig carries, ids 0 to 383.
 */
export const FIXTURE_COUNT = 384;

/**
 * The Rig's Fixture groups, in the order of their Fixtures' ids: 55 on the apron (0 to 54), 65 on the rear truss (55 to
 * 119), 49 on the seven Rails (120 to 168), 26 on the two side ladders (169 to 194), 29 in the back row (195 to 223),
 * and the four banks of Flown battens, front to rear: 48 (224 to 271), 32 (272 to 303), 48 (304 to 351) and 32 (352
 * to 383).
 */
export const FixtureGroup = Schema.Literals(['apron', 'rear-truss', 'rails', 'ladders', 'back-row', 'flown-front', 'flown-second', 'flown-third', 'flown-rear']);

/**
 * One of the Rig's Fixture groups.
 */
export type FixtureGroup = typeof FixtureGroup.Type;

/**
 * A Fixture's id, 0 to 383: its place in the Rig's layout.
 */
export const FixtureId = Schema.Int.check(
  Schema.isBetween({
    maximum: FIXTURE_COUNT - 1,
    minimum: 0,
  }),
).pipe(Schema.brand('FixtureId'));

/**
 * A Fixture's id.
 */
export type FixtureId = typeof FixtureId.Type;

/**
 * A Fixture's index within its group, from 0.
 */
export const FixtureIndex = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)).pipe(Schema.brand('FixtureIndex'));

/**
 * A Fixture's index within its group.
 */
export type FixtureIndex = typeof FixtureIndex.Type;

/**
 * A moving head's channels to program, each left out where it is not programmed: pan and tilt in degrees, the dimmer
 * and the shutter from 0 to 1, the colour, and the zoom as the beam's full angle in degrees.
 */
export const FixtureParameters = Schema.Struct({
  color: Schema.optionalKey(LightColour),
  dimmer: Schema.optionalKey(Level),
  pan: Schema.optionalKey(PanDegrees),
  shutter: Schema.optionalKey(Level),
  tilt: Schema.optionalKey(TiltDegrees),
  zoom: Schema.optionalKey(BeamDegrees),
});

/**
 * A moving head's channels to program.
 */
export type FixtureParameters = typeof FixtureParameters.Type;

/**
 * Which Fixtures to program and with what: one by its id (which wins over a group), one by its group and its index
 * within it, or a whole group without an index. An entry that names no Fixture of the Rig is skipped.
 */
export const FixtureEntry = Schema.Struct({
  group: Schema.optionalKey(FixtureGroup),
  id: Schema.optionalKey(FixtureId),
  index: Schema.optionalKey(FixtureIndex),
  parameters: FixtureParameters,
});

/**
 * Which Fixtures to program and with what.
 */
export type FixtureEntry = typeof FixtureEntry.Type;

/**
 * What to program on some or all Fixtures (`setFixtures`), the entries applied in order, so a later one wins where two
 * name the same Fixture.
 */
export const FixturesCommand = Schema.Struct({
  fixtures: Schema.Array(FixtureEntry),
});

/**
 * What to program on some or all Fixtures.
 */
export type FixturesCommand = typeof FixturesCommand.Type;
