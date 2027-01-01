import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect, Option } from 'effect';

import { diffBaseCommits } from '#src/features/scoped-check/api/change-scope.ts';
import { stopChanges } from '#src/features/scoped-check/lib/check-scope.ts';
import { clonedRepository, commitAll, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';

/**
 * The commits the changes of a session that started on 1 February are counted from.
 */
const sessionBase = (root: string) => {
  return diffBaseCommits(root, ['session-start'], Option.some('2026-02-01T00:00:00Z'));
};

/**
 * What counts as the session's once it has committed a file on the branch the checkout is on, begun to merge
 * `origin/main` in and edited another file; the merge is committed after.
 */
const changesInMerge = Effect.fnUntraced(function* (root: string) {
  yield* writeFiles(root, {
    'committed.ts': 'one',
  });
  yield* commitAll(root, 'in the session', '2026-02-02T11:00:00Z');
  yield* git(root, ['merge', '--quiet', '--no-commit', 'origin/main']);
  yield* writeFiles(root, {
    'edited.ts': 'one',
  });

  const base = yield* sessionBase(root);
  const changes = yield* stopChanges(root, base);
  yield* commitAll(root, 'Take main in', '2026-02-02T12:00:00Z');

  return changes;
});

layer(NodeServices.layer)('diffBaseCommits', (it) => {
  it.effect(
    'takes the fork point of a merge base ref, and the ref’s own commit where git cannot find one (a checkout with no commit yet)',
    () => {
      return Effect.gen(function* () {
        const { first, root } = yield* clonedRepository();

        const forked = yield* diffBaseCommits(
          root,
          [
            {
              mergeBase: 'origin/main',
            },
          ],
          Option.none(),
        );

        yield* git(root, ['switch', '--quiet', '--orphan', 'unborn']);

        const unborn = yield* diffBaseCommits(
          root,
          [
            {
              mergeBase: 'origin/main',
            },
          ],
          Option.none(),
        );

        assert.deepStrictEqual(forked, Option.some([first]));
        assert.deepStrictEqual(unborn, Option.some([first]));
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'takes for `session-start` the later of the commit the session started from and the last one on the remote’s default branch, and both where neither holds the other',
    () => {
      return Effect.gen(function* () {
        const { first, root } = yield* clonedRepository();
        yield* git(root, ['switch', '--quiet', '--create', 'topic']);
        const started = yield* commitAll(root, 'before the session', '2026-01-20T10:00:00Z');
        const onBranch = yield* sessionBase(root);

        yield* git(root, ['switch', '--quiet', 'main']);
        const atFirst = yield* sessionBase(root);
        const merged = yield* commitAll(root, 'merged by others', '2026-02-02T10:00:00Z');
        const unpushed = yield* sessionBase(root);
        yield* git(root, ['push', '--quiet', 'origin', 'main']);
        const onMain = yield* sessionBase(root);

        yield* git(root, ['switch', '--quiet', 'topic']);
        yield* git(root, ['merge', '--quiet', '--no-edit', 'origin/main']);
        const onBoth = yield* sessionBase(root);

        assert.deepStrictEqual([onBranch, atFirst, unpushed, onMain, onBoth], [Option.some([started]), Option.some([first]), Option.some([first]), Option.some([merged]), Option.some([merged, started])]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'reads the default branch the remote names, which alone counts where the history holds nothing from before the session, and the commit the session started from alone where the checkout knows no such branch',
    () => {
      return Effect.gen(function* () {
        const { first, root } = yield* clonedRepository();
        const merged = yield* commitAll(root, 'merged by others', '2026-02-02T10:00:00Z');
        yield* git(root, ['push', '--quiet', 'origin', 'main:develop']);
        yield* git(root, ['remote', 'set-head', 'origin', 'develop']);
        const named = yield* sessionBase(root);

        const beforeAny = yield* diffBaseCommits(root, ['session-start'], Option.some('2025-12-01T00:00:00Z'));
        const undated = yield* diffBaseCommits(root, ['session-start'], Option.none());

        yield* git(root, ['remote', 'remove', 'origin']);
        const none = yield* sessionBase(root);

        assert.deepStrictEqual([named, beforeAny, undated, none], [Option.some([merged]), Option.some([merged]), Option.none(), Option.some([first])]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'counts nothing of others for a session that stops in the middle of merging the default branch in, on a branch it began and on one with work from before it',
    () => {
      return Effect.gen(function* () {
        const { first, root } = yield* clonedRepository();
        yield* git(root, ['switch', '--quiet', '--create', 'resumed']);
        yield* writeFiles(root, {
          'earlier.ts': 'one',
        });
        yield* commitAll(root, 'before the session', '2026-01-20T10:00:00Z');

        yield* git(root, ['switch', '--quiet', 'main']);
        yield* writeFiles(root, {
          'merged.ts': 'one',
        });
        const merged = yield* commitAll(root, 'merged by others', '2026-02-02T10:00:00Z');
        yield* git(root, ['push', '--quiet', 'origin', 'main']);
        yield* git(root, ['switch', '--quiet', '--create', 'begun', first]);

        const begun = yield* changesInMerge(root);
        yield* git(root, ['switch', '--quiet', 'resumed']);
        const resumed = yield* changesInMerge(root);

        const own = {
          commit: merged,
          files: ['committed.ts', 'edited.ts'],
        };

        assert.deepStrictEqual([begun, resumed], [own, own]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
