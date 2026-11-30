import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect } from 'effect';

import { CONFIG_LOAD_DEADLINE } from '#src/features/config/lib/policy-source.ts';
import { hookPayload, hookPayloadOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinIn } from '#tests/helpers/bundled-bin.ts';
import { configProject } from '#tests/helpers/config-files.ts';

/**
 * How long the bin may take beyond the configuration's load deadline before it has ended.
 */
const EXIT_GRACE = Duration.seconds(1);

/**
 * How long a case may run: the load deadline, the grace and the time to start Node, with room to spare.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(20));

/**
 * A configuration that keeps an interval running after it has loaded, as a module that opens a connection might.
 */
const LINGERING_CONFIG = 'setInterval(() => {}, 1000);\nexport default { policies: [] };\n';

/**
 * A configuration that waits for a minute before it exports anything.
 */
const WAITING_CONFIG = 'await new Promise((resolve) => setTimeout(resolve, 60_000));\nexport default { policies: [] };\n';

// A live clock, since the runs are timed on it.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Bundled bin exit', (it) => {
  it.effect(
    'ends as soon as it has answered, even when the configuration keeps a timer running',
    () => {
      return Effect.gen(function* () {
        const root = yield* configProject({
          'harness.config.ts': LINGERING_CONFIG,
        });

        const [took, run] = yield* Effect.timed(runBundledBinIn(root, ['hook', 'PreToolUse'], hookPayloadOf(preToolUse('git status'))));

        assert.strictEqual(run.exitCode, 0);
        assert.isTrue(Duration.isLessThan(took, EXIT_GRACE), `the bin took ${Duration.format(took)}`);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'ends a session start after the load deadline when the configuration never finishes loading, showing why',
    () => {
      return Effect.gen(function* () {
        const root = yield* configProject({
          'harness.config.ts': WAITING_CONFIG,
        });

        const [took, run] = yield* Effect.timed(runBundledBinIn(root, ['hook', 'SessionStart'], hookPayload('SessionStart')));

        assert.strictEqual(run.exitCode, 0);
        assert.include(run.stdout, 'did not load within 5s');
        assert.isTrue(Duration.isLessThan(took, Duration.sum(CONFIG_LOAD_DEADLINE, EXIT_GRACE)), `the bin took ${Duration.format(took)}`);
      });
    },
    CASE_TIMEOUT,
  );
});
