import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { Effect, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { DEADLINE } from '#tests/helpers/hooked-repositories.ts';

// A live clock, since the run is bounded by a real deadline.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('repository-checks', (it) => {
  it.effect('exits 2 where --help skips the check, so a help text never reads as a pass', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const run = yield* runBoundedProcess(
        ChildProcess.make('node', [path.join(import.meta.dirname, '../../src/app/cli.ts'), 'commit-subject', '--help'], {
          forceKillAfter: PROCESS_GRACE,
          stdin: 'ignore',
        }),
        DEADLINE,
      );

      assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(2));
      assert.include(run.stdout, 'commit-subject [flags]');
    });
  });
});
