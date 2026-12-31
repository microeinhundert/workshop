import { DESK_NAME_FORM, FIXTURE_COUNT, type FixtureEntry } from '@microeinhundert/perihelion-remote-control';
import { Array, pipe, Schema, Struct, Tuple } from 'effect';

import { entriesOf } from '#src/shared/model/clip-entries.ts';
import { headRefusals } from '#src/shared/model/head-entry.ts';
import { valuesNamed } from '#src/shared/model/named-values.ts';
import { type DocumentPath, type Refusal, refusedBy } from '#src/shared/model/refusal.ts';
import type { ScoreParts } from '#src/shared/model/score-parts.ts';
import { STAGE_PARTS } from '#src/shared/model/stage-parts.ts';
import { PositionName } from '#src/shared/model/stored-names.ts';

/**
 * The channels that say where a head points.
 */
const POINTING = Tuple.make('pan', 'tilt');

/**
 * What an entry of a stored position sets beside where its heads point, and what of that moves.
 */
const unstillPaths = ({ parameters }: FixtureEntry): readonly DocumentPath[] => {
  const others = pipe(Struct.omit(parameters, POINTING), Struct.keys, Array.map(Array.of));
  const pointing = Struct.pick(parameters, POINTING);

  const moving = Array.map([...valuesNamed(pointing, 'phaser'), ...valuesNamed(pointing, 'swing')], ({ path }) => {
    return path;
  });

  return [...others, ...moving];
};

/**
 * A stored position, as far as what it sets goes.
 */
interface Pointing {
  readonly entries: readonly FixtureEntry[];
}

/**
 * What a stored position says beside where its heads point.
 */
const stillRefusals = ({ entries }: Pointing): readonly Refusal[] => {
  return Array.flatMap(entries, (entry, index) => {
    return Array.map(unstillPaths(entry), (path) => {
      return refusedBy('position-is-still', {
        issue: 'a stored position has the values of pan and tilt alone, and nothing in it moves',
        path: ['entries', index, 'parameters', ...path],
      });
    });
  });
};

/**
 * Where the heads of some groups point, under a name.
 */
export const storedPositionOf = ({ fixtureEntry }: ScoreParts) => {
  return Schema.Struct({
    entries: entriesOf(fixtureEntry, FIXTURE_COUNT).annotate({
      description: 'The pan and tilt of its heads, as the command for them takes it, applied in order. Each entry names its group, so one position may send several groups to one place.',
    }),
    isChangedByHand: Schema.Boolean.annotate({
      description: 'Whether a person changed it. A program that writes Scores leaves such a position as it is.',
    }),
    name: PositionName.annotate({
      description: `The name. ${DESK_NAME_FORM}`,
    }),
  })
    .check(
      Schema.makeFilter(({ entries }) => {
        return headRefusals(entries, ['entries']);
      }),
      Schema.makeFilter(stillRefusals),
    )
    .pipe(
      Schema.encodeKeys({
        entries: 'Entries',
        isChangedByHand: 'bIsChangedByHand',
        name: 'Name',
      }),
    );
};

/**
 * Where the heads of some groups point, under a name.
 */
export const StoredPosition = storedPositionOf(STAGE_PARTS);

/**
 * Where the heads of some groups point, under a name.
 */
export type StoredPosition = typeof StoredPosition.Type;
