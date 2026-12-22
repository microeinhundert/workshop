import { LookupTable } from '@microeinhundert/effect-kit';
import { Predicate, Schema } from 'effect';

import { FixtureParameters } from '#src/shared/model/fixture-parameters.ts';
import { atLeast, between } from '#src/shared/model/measure-range.ts';

/**
 * How many Fixtures the Rig carries, ids 0 to 497.
 */
export const FIXTURE_COUNT = 498;

/**
 * The Rig's Fixture groups, in the order of their Fixtures' ids: 55 on the apron (0 to 54), 65 on the rear truss (55 to
 * 119), 49 on the seven Rails (120 to 168), 26 on the two side ladders (169 to 194), 29 in the back row (195 to 223),
 * the four banks of Flown battens, front to rear: 48 (224 to 271), 32 (272 to 303), 48 (304 to 351) and 32 (352 to
 * 383), and 114 in the backdrop's gap columns (384 to 497).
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

/**
 * A Fixture's id, 0 to 497: its place in the Rig's layout.
 */
export const FixtureId = Schema.Int.check(between(0, FIXTURE_COUNT - 1)).pipe(Schema.brand('FixtureId'));

/**
 * A Fixture's id.
 */
export type FixtureId = typeof FixtureId.Type;

/**
 * A Fixture's index within its group, from 0 to one less than the group's size, which the entry naming it checks.
 */
export const FixtureIndex = Schema.Int.check(atLeast(0)).pipe(Schema.brand('FixtureIndex'));

/**
 * A Fixture's index within its group.
 */
export type FixtureIndex = typeof FixtureIndex.Type;

/**
 * How an entry names its Fixtures.
 */
interface FixtureNaming {
  readonly group?: FixtureGroup;
  readonly id?: FixtureId;
  readonly index?: FixtureIndex;
}

/**
 * Whether an entry's index names a head, or why not: it comes without a group to count in and without an id (which
 * wins), or lies past the last head of its group, as the stage refuses it.
 */
const indexRefusal = (entry: FixtureNaming) => {
  if (Predicate.isUndefined(entry.index)) {
    return true;
  }

  if (Predicate.isUndefined(entry.group)) {
    return (
      Predicate.isNotUndefined(entry.id) || {
        issue: 'an index counts the heads of a group, so it comes with a group',
        path: ['index'],
      }
    );
  }

  const size = FIXTURE_GROUP_SIZES.get(entry.group);

  if (entry.index < size) {
    return true;
  }

  return {
    issue: `index ${entry.index} is past the last head of ${entry.group}, whose ${size} heads are 0 to ${size - 1}`,
    path: ['index'],
  };
};

/**
 * Which Fixtures to program and with what: one by its id (which wins over a group), one by its group and its index
 * within it, or a whole group without an index. An index needs a group (or an id, which wins) and lies within the
 * group; an entry that names no Fixture of the Rig is skipped.
 */
export const FixtureEntry = Schema.Struct({
  group: FixtureGroup.annotate({
    description: 'The group to program. Without an index the entry programs every head of it.',
  }).pipe(Schema.optionalKey),
  id: FixtureId.annotate({
    description: 'One head by its id, its place in the whole Rig. It wins over a group and an index.',
  }).pipe(Schema.optionalKey),
  index: FixtureIndex.annotate({
    description: 'One head of the group, counted from 0 up to one less than the heads the group holds. It comes with a group.',
  }).pipe(Schema.optionalKey),
  parameters: FixtureParameters.annotate({
    description: 'The channels to program on the heads named.',
  }),
}).check(Schema.makeFilter(indexRefusal));

/**
 * Which Fixtures to program and with what.
 */
export type FixtureEntry = typeof FixtureEntry.Type;

/**
 * What to program on some or all Fixtures (`setFixtures`), the entries applied in order, so a later one wins where two
 * name the same Fixture.
 */
export const FixturesCommand = Schema.Struct({
  fixtures: Schema.Array(FixtureEntry).annotate({
    description: 'The heads to program and with what, applied in order: a later entry wins where two name the same head.',
  }),
});

/**
 * What to program on some or all Fixtures.
 */
export type FixturesCommand = typeof FixturesCommand.Type;
