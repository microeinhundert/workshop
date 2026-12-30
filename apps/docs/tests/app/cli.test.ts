import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { commandLineRuns } from '@microeinhundert/test-kit';
import { Duration, Effect } from 'effect';

/**
 * How long the case may take, whose command line starts a process of its own.
 */
const CASE_TIMEOUT = Duration.seconds(30);

/**
 * Runs `docs` as a shell starts it.
 */
const run = commandLineRuns(import.meta.dirname);

layer(NodeServices.layer)('docs', (it) => {
  it.effect(
    'starts as a program of its own and lists its commands',
    () => {
      return Effect.gen(function* () {
        const { exitCode, stderr, stdout } = yield* run(['--help']);

        assert.strictEqual(exitCode, 0);
        assert.strictEqual(stderr, '');
        assert.include(stdout, 'docs <subcommand>');
        assert.include(stdout, 'assemble');
        assert.include(stdout, 'released');
        assert.include(stdout, 'stamp');
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );
});
