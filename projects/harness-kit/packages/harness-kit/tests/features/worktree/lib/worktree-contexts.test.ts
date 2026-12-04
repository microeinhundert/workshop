import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect } from 'effect';

import { WORKTREE_HEALTH_CONSTRUCTOR } from '#src/features/worktree/lib/worktree-health-constructor.ts';
import { sessionStartContext } from '#tests/helpers/session-start.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Runs the Policy at a session start in the given folder, with a free-space limit no disk has less than, and returns the
 * context it adds.
 */
const startIn = (cwd: string) => {
  return sessionStartContext(WORKTREE_HEALTH_CONSTRUCTOR, cwd, {
    lowDisk: '1 B',
  });
};

layer(SESSION_STATE_LAYER)('WORKTREE_HEALTH_CONSTRUCTOR on a half-installed node_modules', (it) => {
  it.effect('names the locked packages a node_modules lacks (an install that was killed) and says to run the install again, leaving out an optional one that is absent', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'node_modules/present/package.json': {
          name: 'present',
        },
        'package-lock.json': {
          lockfileVersion: 3,
          packages: {
            '': {
              name: 'fixture',
            },
            'node_modules/@scope/other-platform': {
              optional: true,
            },
            'node_modules/gone': {},
            'node_modules/present': {},
            'node_modules/present/node_modules/nested-gone': {},
            'packages/local': {},
          },
        },
        'package.json': {
          name: 'fixture',
        },
      });

      const context = yield* startIn(root);

      assert.include(context, `${root}/node_modules is half installed`);
      assert.include(context, '2 of the 3 packages');
      assert.include(context, 'node_modules/gone, node_modules/present/node_modules/nested-gone');
      assert.include(context, 'run `npm ci` again');
      assert.notInclude(context, 'other-platform');
    });
  });

  it.effect('adds nothing for a complete install, a checkout not installed yet, one without a lockfile, or one whose lockfile cannot be read, rather than dropping the other checks', () => {
    return Effect.gen(function* () {
      const lock = {
        lockfileVersion: 3,
        packages: {
          '': {},
          'node_modules/present': {},
        },
      };

      const complete = yield* temporaryDirectory({
        'node_modules/present/package.json': {
          name: 'present',
        },
        'package-lock.json': lock,
      });

      const fresh = yield* temporaryDirectory({
        'package-lock.json': lock,
      });

      const unlocked = yield* temporaryDirectory({
        'node_modules/present/package.json': {
          name: 'present',
        },
      });

      const unreadable = yield* temporaryDirectory({
        'node_modules/present/package.json': {
          name: 'present',
        },
        'package-lock.json/not-a-file.json': {},
      });

      const contexts = yield* Effect.forEach(
        [complete, fresh, unlocked, unreadable],
        (root) => {
          return startIn(root);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(contexts, ['', '', '', '']);
    });
  });
});
