import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { commandLineRuns } from '@microeinhundert/test-kit';
import { Effect } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { DEADLINE } from '#tests/helpers/hooked-repositories.ts';

// A live clock, since the run is bounded by a real deadline.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('repository-checks', (it) => {
  it.effect('exits 2 where --help skips the check, so a help text never reads as a pass', () => {
    return Effect.gen(function* () {
      const run = yield* commandLineRuns(import.meta.dirname)(['commit-subject', '--help'], {
        deadline: DEADLINE,
      });

      assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(2));
      assert.include(run.stdout, 'commit-subject [flags]');
    });
  });
});
