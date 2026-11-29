import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, Stream } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { runProcess } from '#src/shared/lib/run-process.ts';

/**
 * More than a pipe buffer holds (64 KiB on Linux, 16 KiB elsewhere).
 */
const MEBIBYTE = 1024 * 1024;

/**
 * How long a case gets before it counts as a hang.
 */
const CASE_TIMEOUT = Duration.seconds(30);

/**
 * How long a child gets to stop when its run is interrupted before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(2);

/**
 * A Node child that runs a script, with no standard input.
 */
const node = (script: string) => {
  return ChildProcess.make('node', ['-e', script], {
    forceKillAfter: SHUTDOWN_GRACE,
    stdin: 'ignore',
  });
};

layer(NodeServices.layer)('runProcess', (it) => {
  it.effect(
    'returns the output of a child that fills the standard error pipe',
    () => {
      return Effect.gen(function* () {
        const run = yield* runProcess(node(`process.stderr.write('e'.repeat(${MEBIBYTE})); process.stdout.write('result');`));

        assert.strictEqual(run.stdout, 'result');
        assert.strictEqual(run.stderr.length, MEBIBYTE);
        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0));
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect(
    'returns the output of a child that fills the standard output pipe',
    () => {
      return Effect.gen(function* () {
        const run = yield* runProcess(node(`process.stdout.write('o'.repeat(${MEBIBYTE})); process.stderr.write('warning'); process.exitCode = 3;`));

        assert.strictEqual(run.stdout.length, MEBIBYTE);
        assert.strictEqual(run.stderr, 'warning');
        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(3));
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect(
    'fails when the command cannot be run',
    () => {
      return Effect.gen(function* () {
        const failure = yield* runProcess(
          ChildProcess.make('studio-no-such-tool', {
            forceKillAfter: SHUTDOWN_GRACE,
            stdin: 'ignore',
          }),
        ).pipe(Effect.flip);

        assert.strictEqual(failure._tag, 'PlatformError');
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect(
    'lets a consumer of the draining stream end early without hanging a child that fills both pipes',
    () => {
      return Effect.gen(function* () {
        const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

        const first = yield* childProcessSpawner.streamLines(node(`process.stderr.write('e'.repeat(${MEBIBYTE})); setInterval(() => process.stdout.write('line\\n'), 1);`)).pipe(Stream.take(1), Stream.runCollect);

        assert.deepStrictEqual(first, ['line']);
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );
});
