import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect } from 'effect';

import { commandLineRuns } from '#tests/helpers/command-runs.ts';

/**
 * How long the case may take, whose command line starts a process of its own.
 */
const CASE_TIMEOUT = Duration.seconds(30);

/**
 * Runs `house-rules` as a shell starts it.
 */
const run = commandLineRuns(import.meta.dirname);

layer(NodeServices.layer)('house-rules', (it) => {
  it.effect(
    'starts as a program of its own and lists its commands',
    () => {
      return Effect.gen(function* () {
        const { exitCode, stderr, stdout } = yield* run(['--help']);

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
