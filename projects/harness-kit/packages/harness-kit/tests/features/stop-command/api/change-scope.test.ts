import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { Effect, Option } from 'effect';

import { diffBaseCommit } from '#src/features/stop-command/api/change-scope.ts';
import { clonedRepository, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';

layer(NodeServices.layer)('diffBaseCommit', (it) => {
  it.effect(
    'takes the fork point of a merge base ref, and the ref’s own commit where git cannot find one (a checkout with no commit yet)',
    () => {
      return Effect.gen(function* () {
        const { first, root } = yield* clonedRepository();

        const forked = yield* diffBaseCommit(
          root,
          [
            {
              mergeBase: 'origin/main',
            },
          ],
          Option.none(),
        );

        yield* git(root, ['switch', '--quiet', '--orphan', 'unborn']);

        const unborn = yield* diffBaseCommit(
          root,
          [
            {
              mergeBase: 'origin/main',
            },
          ],
          Option.none(),
        );

        assert.deepStrictEqual(forked, Option.some(first));
        assert.deepStrictEqual(unborn, Option.some(first));
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
