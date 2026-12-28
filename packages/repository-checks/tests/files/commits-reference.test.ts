import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { repositoryRoot } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

import { checkSubject } from '#src/features/commits/lib/subject-check.ts';

/**
 * The type in the first cell of a row of the reference's table of types.
 */
const TYPE_CELL = /(?<=^\| `)[a-z]+(?=` +\|)/gmu;

/**
 * The types on the line of a refusal that lists them.
 */
const TYPES_LINE = /(?<=^Types: +)\S.*$/gmu;

/**
 * Each match of a pattern in a text.
 */
const matchesOf = (text: string, pattern: RegExp) => {
  return pipe(
    text,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.map(([match]) => {
      return match;
    }),
  );
};

layer(NodeServices.layer)('Reference of the commit format', (it) => {
  it.effect('explains the types the command allows, in their order', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* repositoryRoot(import.meta.dirname);

      const reference = yield* fileSystem.readFileString(path.join(root, 'docs/conventions/commits.md'));

      const { message } = yield* Effect.flip(
        checkSubject('no subject', {
          kind: 'commit',
          root,
        }),
      );

      assert.deepStrictEqual(matchesOf(message, TYPES_LINE), [pipe(matchesOf(reference, TYPE_CELL), Array.join(', '))]);
    });
  });
});
