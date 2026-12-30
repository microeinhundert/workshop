import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

import { toolRun } from '#tests/helpers/tool-run.ts';

/**
 * How long the case may take, whose command line starts a process of its own.
 */
const CASE_TIMEOUT = Duration.seconds(30);

layer(NodeServices.layer)('house-rules', (it) => {
  it.effect(
    'starts as a program of its own and lists its commands',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const { exitCode, stderr, stdout } = yield* toolRun(
          ChildProcess.make('node', [path.join(import.meta.dirname, '..', '..', 'src', 'app', 'cli.ts'), '--help'], {
            extendEnv: true,
            forceKillAfter: Duration.seconds(5),
            stdin: 'ignore',
          }),
        );

        assert.strictEqual(exitCode, 0);
        assert.strictEqual(stderr, '');
        assert.include(stdout, 'house-rules <subcommand>');
        assert.include(stdout, 'lint-fix');
        assert.include(stdout, 'lint-rule');
        assert.include(stdout, 'new-rule');
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );
});
