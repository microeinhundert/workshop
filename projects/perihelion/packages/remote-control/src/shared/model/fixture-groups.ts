// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { LookupTable } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * The Rig's Fixture groups, in the order of their Fixtures' ids: 55 on the apron (0 to 54), 65 on the
 * rear truss (55 to 119), 49 on the seven Rails (120 to 168), 26 on the two side ladders (169 to 194),
 * 29 in the back row (195 to 223), the four banks of Flown battens, front to rear: 48 (224 to 271), 32
 * (272 to 303), 48 (304 to 351) and 32 (352 to 383), and 114 in the backdrop's gap columns (384 to 497).
 */
export const FixtureGroup = Schema.Literals(['apron', 'rear-truss', 'rails', 'ladders', 'back-row', 'flown-front', 'flown-second', 'flown-third', 'flown-rear', 'gap-columns']);

/**
 * One of the Rig's Fixture groups.
 */
export type FixtureGroup = typeof FixtureGroup.Type;

/**
 * How many Fixtures each group holds, the bound of an index within it.
 */
export const FIXTURE_GROUP_SIZES = LookupTable.make<FixtureGroup, number>({
  apron: 55,
  'back-row': 29,
  'flown-front': 48,
  'flown-rear': 32,
  'flown-second': 32,
  'flown-third': 48,
  'gap-columns': 114,
  ladders: 26,
  rails: 49,
  'rear-truss': 65,
});
