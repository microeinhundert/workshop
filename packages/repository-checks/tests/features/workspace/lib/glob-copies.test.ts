import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, String } from 'effect';

import { decodeAction } from '#src/features/workflows/model/workflow.ts';
import { formatNegationMismatches, installCachePathMismatches } from '#src/features/workspace/lib/glob-copies.ts';

/**
 * The workspace globs of the fixture repository.
 */
const GLOBS = ['apps/*', 'packages/*', 'projects/*/apps/*', '!packages/sandbox'];

/**
 * The lines of a path list, indented as the `path:` block of a step holds them.
 */
const indented = (paths: string) => {
  return Array.map(String.split(paths, '\n'), (line) => {
    return `          ${line}`;
  });
};

/**
 * An install action whose restore and save steps cache the given paths, one per line, and whose other step caches
 * nothing.
 */
const installAction = (restorePaths: string, savePaths: string) => {
  const lines = [
    'runs:',
    '  using: composite',
    '  steps:',
    '    - uses: actions/cache/restore@abc',
    '      with:',
    '        path: |',
    ...indented(restorePaths),
    '        key: node-modules',
    '    - run: npm ci',
    '    - uses: actions/cache/save@abc',
    '      with:',
    '        path: |',
    ...indented(savePaths),
    '        key: node-modules',
    '',
  ];

  return decodeAction(Array.join(lines, '\n'));
};

describe('workspace glob copies', () => {
  describe('installCachePathMismatches', () => {
    it.effect('passes the cache paths of every workspace glob and the root node_modules, negations left out', () => {
      return Effect.gen(function* () {
        const paths = 'node_modules\napps/*/node_modules\npackages/*/node_modules\nprojects/*/apps/*/node_modules';
        const action = yield* installAction(paths, paths);

        assert.deepStrictEqual(installCachePathMismatches(GLOBS, action), []);
      });
    });

    it.effect('names the path a glob lacks and the path no glob names, in each cache step', () => {
      return Effect.gen(function* () {
        const action = yield* installAction('node_modules\napps/*/node_modules\npackages/*/node_modules', 'node_modules\napps/*/node_modules\npackages/*/node_modules\nprojects/*/apps/*/node_modules\nlibs/*/node_modules');

        assert.deepStrictEqual(installCachePathMismatches(GLOBS, action), [
          'the install action’s step 1 (actions/cache/restore) lacks the cache path projects/*/apps/*/node_modules, which the workspace glob projects/*/apps/* names',
          'the install action’s step 3 (actions/cache/save) has the cache path libs/*/node_modules, which no workspace glob names',
        ]);
      });
    });
  });

  describe('formatNegationMismatches', () => {
    it('passes the negations of every workspace glob in both root format scripts', () => {
      const command = "vp fmt . '!apps/**' '!packages/**' '!projects/*/apps/**'";

      assert.deepStrictEqual(
        formatNegationMismatches(GLOBS, {
          'fmt:root': command,
          'fmt:root:check': "vp fmt --check . '!apps/**' '!packages/**' '!projects/*/apps/**'",
        }),
        [],
      );
    });

    it('names the negation a glob lacks, the negation no glob names and a script that is missing', () => {
      assert.deepStrictEqual(
        formatNegationMismatches(GLOBS, {
          'fmt:root': "vp fmt . '!apps/**' '!libs/**' '!packages/**'",
        }),
        [
          'the root script fmt:root lacks the negation !projects/*/apps/**, which the workspace glob projects/*/apps/* names',
          'the root script fmt:root has the negation !libs/**, which no workspace glob names',
          'the root manifest has no script fmt:root:check',
        ],
      );
    });
  });
});
