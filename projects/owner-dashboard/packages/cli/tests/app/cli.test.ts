import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { commandLineRuns, temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect } from 'effect';

/**
 * How long the case may take, whose command line starts a process of its own.
 */
const CASE_TIMEOUT = Duration.seconds(30);

layer(NodeServices.layer)('The command line of the Dashboard', (it) => {
  it.effect(
    'says as a program of its own what is missing, and prints nothing to upload',
    () => {
      return Effect.gen(function* () {
        const home = yield* temporaryDirectory({
          '.config/owner-dashboard/trial-page': 'secret-address',
        });

        const { exitCode, stderr, stdout } = yield* commandLineRuns(import.meta.dirname)(['prepare', '--trial'], {
          env: {
            HOME: home,
          },
        });

        assert.strictEqual(exitCode, 1);
        assert.strictEqual(stdout, '');
        assert.include(stderr, 'does not hold the ID of an artifact');
        assert.notInclude(stderr, 'secret-address');
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );
});
