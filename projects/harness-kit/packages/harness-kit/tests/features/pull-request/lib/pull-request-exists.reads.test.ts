import { assert, layer } from '@effect/vitest';
import { recordingSpawner } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { Array, Effect } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { existsAnswer, workBranch } from '#tests/helpers/pull-request-world.ts';
import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';

/**
 * The git command that reads the default branch of `origin`.
 */
const REMOTE_HEAD = 'git symbolic-ref --quiet refs/remotes/origin/HEAD';

layer(SESSION_STATE_LAYER)('pull request exists, its git reads', (it) => {
  it.effect(
    'reads the default branch once per touched branch, for both the shared branches and the bases',
    () => {
      return Effect.gen(function* () {
        const root = yield* workBranch;
        const { spawned, spawner } = yield* recordingSpawner;

        yield* existsAnswer(
          root,
          {},
          {
            body: false,
            currency: false,
          },
        ).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));

        const commands = yield* spawned;

        assert.strictEqual(
          Array.countBy(commands, (command) => {
            return command === REMOTE_HEAD;
          }),
          1,
        );
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
