import { FIXTURE_GROUP_SIZES, type FixtureEntry, type FixtureGroup, FixtureIndex, SelectionCount, SelectionOffset } from '@microeinhundert/perihelion-remote-control';
import { Option, Predicate, Schema } from 'effect';

import { type DocumentPath, type Refusal, refusalsOf, refusedBy, refusedUnless } from '#src/shared/model/refusal.ts';
import type { ScoreParts } from '#src/shared/model/score-parts.ts';
import { STAGE_PARTS } from '#src/shared/model/stage-parts.ts';
import { PositionName } from '#src/shared/model/stored-names.ts';

/**
 * Which heads of a group go to a stored position. The position gives each
 * its place, so this has none of the rules of a selection that change one.
 */
const pickOf = ({ selectionOrder }: ScoreParts) => {
  return Schema.Struct({
    every: SelectionCount.annotate({
      default: SelectionCount.make(1),
      description: 'How far on the next one picked is: 1 picks all, 2 every second.',
    }).pipe(Schema.optionalKey),
    offset: SelectionOffset.annotate({
      default: SelectionOffset.make(0),
      description: 'The first one picked, counted from 0.',
    }).pipe(Schema.optionalKey),
    order: selectionOrder
      .annotate({
        default: 'heads',
        description: 'What is counted: each head by itself, the lines they stand in, or the places within a line.',
      })
      .pipe(Schema.optionalKey),
  }).pipe(
    Schema.encodeKeys({
      every: 'Every',
      offset: 'Offset',
      order: 'Order',
    }),
  );
};

/**
 * An entry that sends heads to a stored position, as far as the heads go.
 */
interface Sent {
  readonly group: FixtureGroup;
  readonly index?: FixtureIndex;
}

/**
 * Whether an index names a head of its group, or why not, as the client says it of its own entries.
 */
const indexRefusal = ({ group, index = FixtureIndex.make(0) }: Sent) => {
  const size = FIXTURE_GROUP_SIZES.get(group);

  return (
    index < size || {
      issue: `index ${index} is past the last head of ${group}, whose ${size} heads are 0 to ${size - 1}`,
      path: ['index'],
    }
  );
};

/**
 * An entry that sends heads to a stored position. It is the format's own: no command of the Stage has it.
 */
const positionEntryOf = (parts: ScoreParts) => {
  return Schema.Struct({
    group: parts.fixtureGroup.annotate({
      description: 'The group whose heads go there. Without an index, every head of it does.',
    }),
    index: FixtureIndex.annotate({
      description: 'One head of the group, counted from 0.',
    }).pipe(Schema.optionalKey),
    position: PositionName.annotate({
      description: 'The stored position they go to, one that the Score brings. It stands in place of `Parameters`.',
    }),
    selection: pickOf(parts)
      .annotate({
        description: 'Which of the heads go there. It changes nothing in where the position sends each.',
      })
      .pipe(Schema.optionalKey),
  })
    .check(Schema.makeFilter(indexRefusal))
    .pipe(
      Schema.encodeKeys({
        group: 'Group',
        index: 'Index',
        position: 'Position',
        selection: 'Selection',
      }),
    );
};

/**
 * An entry that sends heads to a stored position.
 */
const PositionEntry = positionEntryOf(STAGE_PARTS);

/**
 * An entry that sends heads to a stored position.
 */
export type PositionEntry = typeof PositionEntry.Type;

/**
 * An entry of heads: what the command for them takes, or a stored position they go to.
 */
export const headEntryOf = (parts: ScoreParts) => {
  return Schema.Union([parts.fixtureEntry, positionEntryOf(parts)], {
    mode: 'oneOf',
  });
};

/**
 * An entry of heads.
 */
export type HeadEntry = FixtureEntry | PositionEntry;

/**
 * Whether an entry sends its heads to a stored position.
 */
export const isPositionEntry = (entry: HeadEntry): entry is PositionEntry => {
  return Predicate.hasProperty(entry, 'position');
};

/**
 * An entry of heads, as far as which it names goes.
 */
interface Naming {
  readonly group?: FixtureGroup;
  readonly id?: number;
}

/**
 * Why an entry does not say which group its heads are of, if it does not. An id counts through
 * the whole Rig and wins over a group, so a single head is named by its index in its group.
 */
export const headRefusal = ({ group, id }: Naming): Option.Option<Refusal> => {
  if (Predicate.isNotUndefined(id)) {
    return Option.some(
      refusedBy('head-in-group', {
        issue: 'a single head is named by its group and its index in that, not by an id',
        path: ['id'],
      }),
    );
  }

  return refusedUnless(
    Predicate.isNotUndefined(group),
    refusedBy('head-in-group', {
      issue: 'an entry names the group of its heads',
      path: ['group'],
    }),
  );
};

/**
 * The entries of a list that do not say which group their heads are of, by the path of the list.
 */
export const headRefusals = (entries: readonly Naming[], list: DocumentPath): readonly Refusal[] => {
  return refusalsOf(entries, (entry, index) => {
    return Option.map(headRefusal(entry), ({ issue, path }) => {
      return {
        issue,
        path: [...list, index, ...path],
      };
    });
  });
};
