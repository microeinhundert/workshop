import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, FileSystem, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * Runs Vitest on a suite whose tests outlast their timeout (`tests/helpers/timeout-fixture.ts`) and gives its report,
 * standard output and error together.
 */
const reportOfTimedOutSuite = Effect.fn('reportOfTimedOutSuite')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const config = path.join(folder, 'vitest.config.mjs');
  const root = path.join(import.meta.dirname, '..', '..');

  yield* fileSystem.writeFileString(config, "export default { test: { include: ['tests/helpers/timeout-fixture.ts'] } };\n");

  const run = yield* runProcess(
    ChildProcess.make('sh', ['-c', 'npx vitest run --root "$1" --config "$2" 2>&1', 'timeout-report', root, config], {
      cwd: root,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  return run.stdout;
});

layer(NodeServices.layer)('A test that runs past its timeout', (it) => {
  it.effect(
    'fails with a message that names the timeout, not with an error of no value',
    () => {
      return Effect.gen(function* () {
        const report = yield* reportOfTimedOutSuite();

        assert.include(report, 'Test timed out in 500ms');
        assert.notInclude(report, 'Unknown error: undefined');
      });
    },
    Duration.toMillis(Duration.seconds(60)),
  );
});
