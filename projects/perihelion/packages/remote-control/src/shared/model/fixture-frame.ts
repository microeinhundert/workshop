import { Schema } from 'effect';

import { LightColour } from '#src/shared/model/light-colour.ts';
import { OriginalVector } from '#src/shared/model/original-vector.ts';
import { NonNegative } from '#src/shared/model/show-measures.ts';

/**
 * How many Fixtures the Rig carries: 55 on the apron, 65 in the high rear row, 49 on the rails, 26 on the side
 * ladders, 29 in the back row and 160 on the flown battens.
 */
export const FIXTURE_COUNT = 384;

/**
 * One Fixture's look for a frame: which of the {@link FIXTURE_COUNT} it is, the direction it aims in the original's
 * axes, its colour, its power, and its beam's width and length in metres.
 */
export const Fixture = Schema.Struct({
  aim: OriginalVector,
  colour: LightColour,
  index: Schema.Int.check(
    Schema.isBetween({
      maximum: FIXTURE_COUNT - 1,
      minimum: 0,
    }),
  ),
  length: NonNegative,
  power: NonNegative,
  width: NonNegative,
});

/**
 * One Fixture's look for a frame.
 */
export type Fixture = typeof Fixture.Type;

/**
 * The look of some or all Fixtures for one frame (`SetFixtures`), sent in one call; a Fixture left out keeps its look.
 */
export const FixtureFrame = Schema.Struct({
  fixtures: Schema.Array(Fixture),
});

/**
 * The look of some or all Fixtures for one frame.
 */
export type FixtureFrame = typeof FixtureFrame.Type;
