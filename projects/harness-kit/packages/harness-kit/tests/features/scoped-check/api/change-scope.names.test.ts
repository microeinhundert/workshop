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
        const untrackedSince = yield* changedSince(root, first);
        const untrackedStatus = yield* statusFiles(root);

        yield* git(root, ['add', '--all']);
        const stagedStatus = yield* statusFiles(root);
        const stagedSince = yield* changedSince(root, first);

        const committed = yield* commitAll(root, 'unusual names', '2026-02-02T10:00:00Z');
        const committedSince = yield* changedSince(root, first);

        yield* writeFiles(root, Record.map(files, Function.constant('two')));
        const editedStatus = yield* statusFiles(root);
        const editedSince = yield* changedSince(root, committed);

        const listings = Array.map([untrackedSince, untrackedStatus, stagedStatus, stagedSince, committedSince, editedStatus, editedSince], Array.sort(Order.String));

        assert.deepStrictEqual(listings, Array.replicate(UNUSUAL_NAMES, 7));
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
