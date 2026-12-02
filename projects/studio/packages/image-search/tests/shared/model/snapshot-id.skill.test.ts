import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, Schema, String } from 'effect';

import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';

/**
 * The plugin skill's reference on snapshot IDs, relative to the repository root.
 */
const SNAPSHOT_SCENES = ['projects', 'studio', 'apps', 'plugin', 'skills', 'flux-person-compose-studio', 'references', 'snapshot-scenes.md'];

/**
 * The first line after the skill's table of snapshot IDs.
 */
const NEXT_SECTION = '## Attach';

/**
 * The heading of the skill's section on snapshot IDs.
 */
const SECTION = '## Snapshot IDs';

/**
 * The provider names the skill's table starts its rows with.
 */
const PROVIDER_NAMES = ['Commons', 'Flickr', 'Openverse'];

/**
 * Whether a text is a snapshot id.
 */
const isSnapshotId = Schema.is(SnapshotIdSchema);

/**
 * What a table row of the skill claims: the IDs it gives as examples, the IDs it reads out of a message, and the texts
 * it says are no ID.
 */
interface RowClaims {
  readonly examples: readonly string[];
  readonly nonIds: readonly string[];
  readonly read: readonly string[];
}

/**
 * The code spans of a text.
 */
const codeSpans = (text: string) => {
  return pipe(
    text,
    String.matchAll(/`([^`]+)`/gu),
    Array.fromIterable,
    Array.flatMap((match) => {
      return Array.drop(match, 1);
    }),
  );
};

/**
 * The trimmed cell of a table row at an index, empty where the row has none.
 */
const cellAt = (cells: readonly string[], index: number) => {
  return pipe(cells, Array.get(index), Option.getOrElse(Function.constant('')));
};

/**
 * What a line of the skill claims, none for a line that is no table row: a provider row gives an example, a row
 * that starts "Scene" reads an ID, and a row that starts "No snapshot ID" names texts that are none.
 */
const claimsOfLine = (line: string): RowClaims => {
  const cells = pipe(line, String.split('|'), Array.drop(1), Array.map(String.trim));

  const none: RowClaims = {
    examples: [],
    nonIds: [],
    read: [],
  };

  if (Array.contains(PROVIDER_NAMES, cellAt(cells, 0))) {
    return {
      ...none,
      examples: codeSpans(cellAt(cells, 2)),
    };
  }

  if (pipe(cellAt(cells, 1), String.startsWith('Scene `'))) {
    return {
      ...none,
      read: codeSpans(cellAt(cells, 1)),
    };
  }

  if (pipe(cellAt(cells, 1), String.startsWith('No snapshot ID'))) {
    return {
      ...none,
      nonIds: codeSpans(cellAt(cells, 0)),
    };
  }

  return none;
};

/**
 * The claims of every row of the skill's section on snapshot IDs.
 */
const claimsOf = (markdown: string) => {
  const claims = pipe(markdown, String.split(NEXT_SECTION), Array.headNonEmpty, String.split(SECTION), Array.lastNonEmpty, String.split('\n'), Array.map(claimsOfLine));

  return {
    examples: Array.flatMap(claims, (claim) => {
      return claim.examples;
    }),
    nonIds: Array.flatMap(claims, (claim) => {
      return claim.nonIds;
    }),
    read: Array.flatMap(claims, (claim) => {
      return claim.read;
    }),
  };
};

layer(NodeServices.layer)('Plugin skill snapshot IDs', (it) => {
  it.effect('gives only examples and readings that decode as snapshot IDs, and non-IDs that do not', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* workspaceRoot(import.meta.dirname);
      const markdown = yield* fileSystem.readFileString(path.join(root, ...SNAPSHOT_SCENES));
      const { examples, nonIds, read } = claimsOf(markdown);

      assert.lengthOf(examples, 3, 'the table gives one example per provider');
      assert.isTrue(Array.isReadonlyArrayNonEmpty(read), 'the skill reads no ID out of a message');
      assert.isTrue(Array.isReadonlyArrayNonEmpty(nonIds), 'the skill names no text that is no ID');

      Array.forEach([...examples, ...read], (id) => {
        assert.isTrue(isSnapshotId(id), `${id} is in the skill as an ID but SnapshotIdSchema rejects it`);
      });
      Array.forEach(nonIds, (text) => {
        assert.isFalse(isSnapshotId(text), `${text} is in the skill as no ID but SnapshotIdSchema accepts it`);
      });
    });
  });
});
