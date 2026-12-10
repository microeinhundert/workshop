import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * How long a case may run: starting Node on the sources takes a second, far below it.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(30));

/**
 * Runs `tests/helpers/json-printer-run.ts` in Node with the given case, as the docs' generator runs the reference
 * printer, and returns its exit code and what it wrote.
 */
const printerRun = Effect.fn('printerRun')(function* (printerCase: string) {
  const path = yield* Path.Path;

  return yield* runProcess(
    ChildProcess.make('node', [path.join(import.meta.dirname, '..', '..', 'helpers', 'json-printer-run.ts'), printerCase], {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});

layer(NodeServices.layer)('printJson', (it) => {
  it.effect(
    'prints the value as JSON on standard output and logs on standard error, so the output decodes',
    () => {
      return Effect.gen(function* () {
        const run = yield* printerRun('value');

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0));
        assert.strictEqual(run.stdout, '{\n  "printed": true\n}\n');
        assert.include(run.stderr, 'printer_layer_built');
        assert.include(run.stderr, 'printer_value_read');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    "writes a failing program's cause on standard error and nothing on standard output, and ends with 1",
    () => {
      return Effect.gen(function* () {
        const run = yield* printerRun('failure');

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(1));
        assert.strictEqual(run.stdout, '');
        assert.include(run.stderr, 'the value could not be read');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'writes the cause of a layer that cannot be built on standard error and nothing on standard output, and ends with 1',
    () => {
      return Effect.gen(function* () {
        const run = yield* printerRun('layer-failure');

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(1));
        assert.strictEqual(run.stdout, '');
        assert.include(run.stderr, 'the layer could not be built');
      });
    },
    CASE_TIMEOUT,
  );
});
