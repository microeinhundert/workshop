import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, Function, Order, Record } from 'effect';

import { changedSince, statusFiles } from '#src/features/scoped-check/api/change-scope.ts';
import { clonedRepository, commitAll, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';

/**
 * Names git quotes in a listing of lines, or that trimming the listing would change, in their sorted order.
 */
const UNUSUAL_NAMES = [' first.ts', 'grün.ts', 'tab\tname.ts', 'two\nlines.ts'];

layer(NodeServices.layer)('the changed files of a working copy', (it) => {
  it.effect(
    'are listed under their own names, whatever characters these hold: committed since the base, uncommitted and untracked',
    () => {
      return Effect.gen(function* () {
        const { first, root } = yield* clonedRepository();

        const files = Record.fromIterableWith(UNUSUAL_NAMES, (name) => {
          return [name, 'one'];
        });

        yield* writeFiles(root, files);
        const untrackedSince = yield* changedSince(root, [first]);
        const untrackedStatus = yield* statusFiles(root);

        yield* git(root, ['add', '--all']);
        const stagedStatus = yield* statusFiles(root);
        const stagedSince = yield* changedSince(root, [first]);

        const committed = yield* commitAll(root, 'unusual names', '2026-02-02T10:00:00Z');
        const committedSince = yield* changedSince(root, [first]);

        yield* writeFiles(root, Record.map(files, Function.constant('two')));
        const editedStatus = yield* statusFiles(root);
        const editedSince = yield* changedSince(root, [committed]);

        const listings = Array.map([untrackedSince, untrackedStatus, stagedStatus, stagedSince, committedSince, editedStatus, editedSince], Array.sort(Order.String));

        assert.deepStrictEqual(listings, Array.replicate(UNUSUAL_NAMES, 7));
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'since several commits are those of a folder that the later commits and the working tree changed, a conflict settled in a merge among them, each relative to the folder',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* clonedRepository();
        yield* git(root, ['switch', '--quiet', '--create', 'topic']);
        yield* writeFiles(root, {
          ' app/both.ts': 'topic',
          ' app/topic.ts': 'topic',
          'both.ts': 'topic',
        });
        const started = yield* commitAll(root, 'on the branch', '2026-01-20T10:00:00Z');

        yield* git(root, ['switch', '--quiet', 'main']);
        yield* writeFiles(root, {
          ' app/both.ts': 'main',
          ' app/merged.ts': 'main',
          'both.ts': 'main',
        });
        const merged = yield* commitAll(root, 'merged by others', '2026-02-02T10:00:00Z');

        yield* git(root, ['switch', '--quiet', 'topic']);
        yield* git(root, ['merge', '--quiet', '--strategy', 'ours', '--no-commit', 'main']);
        yield* writeFiles(root, {
          ' app/both.ts': 'settled',
          ' app/merged.ts': 'main',
          'both.ts': 'settled',
        });
        yield* commitAll(root, 'Take main in', '2026-02-02T11:00:00Z');

        yield* writeFiles(root, {
          ' app/grün.ts': 'one',
          'outside.ts': 'one',
        });
        yield* commitAll(root, 'in the session', '2026-02-02T12:00:00Z');
        yield* writeFiles(root, {
          ' app/untracked.ts': 'one',
        });

        const files = yield* changedSince(`${root}/ app`, [merged, started]);

        assert.deepStrictEqual(Array.sort(files, Order.String), ['both.ts', 'grün.ts', 'untracked.ts']);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
