// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Predicate, Schema } from 'effect';

import { FIXTURE_GROUP_SIZES, FixtureGroup } from '#src/shared/model/fixture-groups.ts';
import { FixtureParameters } from '#src/shared/model/fixture-parameters.ts';
import { atLeast, between } from '#src/shared/model/measure-range.ts';
import { Selection } from '#src/shared/model/selection.ts';

/**
 * How many Fixtures the Rig carries, ids 0 to 497.
 */
export const FIXTURE_COUNT = 498;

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
    description: 'One head of the group, counted from 0 up to one less than the heads the group holds, line after line from the audience’s left, along a line from its left or its foot. It comes with a group.',
  }).pipe(Schema.optionalKey),
  parameters: FixtureParameters.annotate({
    description: 'The channels to program on the heads named.',
  }),
  selection: Selection.annotate({
    description: 'Which of the heads named to program, and in which places a spread or a phaser counts them. Left out, all of them, each in a place of its own.',
  }).pipe(Schema.optionalKey),
}).check(Schema.makeFilter(indexRefusal));

/**
 * Which Fixtures to program and with what.
 */
export type FixtureEntry = typeof FixtureEntry.Type;

/**
 * What to program on some or all Fixtures (`setFixtures`), the entries
 * applied in order, so a later one wins where two name the same Fixture.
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
