import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { commandLineRuns } from '@microeinhundert/test-kit';
import { Duration, Effect } from 'effect';

/**
 * How long the case may take, whose command line starts a process of its own.
 */
const CASE_TIMEOUT = Duration.seconds(30);

/**
 * Runs `house-storybook` as a shell starts it.
 */
const run = commandLineRuns(import.meta.dirname);

layer(NodeServices.layer)('house-storybook', (it) => {
  it.effect(
    'starts as a program of its own and lists its commands',
    () => {
      return Effect.gen(function* () {
        const { exitCode, stderr, stdout } = yield* run(['--help']);

        assert.strictEqual(exitCode, 0);
        assert.strictEqual(stderr, '');
        assert.include(stdout, 'house-storybook <subcommand>');
        assert.include(stdout, 'build');
        assert.include(stdout, 'review');
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );
});
