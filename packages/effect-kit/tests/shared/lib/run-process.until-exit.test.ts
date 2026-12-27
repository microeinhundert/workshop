import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { ByteSize, Duration, Effect, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ProcessSignalled } from '#src/shared/lib/process-failures.ts';
import { runProcess, runProcessUntilExit } from '#src/shared/lib/run-process.ts';

/**
 * More than a pipe buffer holds (64 KiB on Linux, 16 KiB elsewhere).
 */
const MEBIBYTE = ByteSize.toNumberUnsafe(ByteSize.mebibytes(1));

/**
 * How long a case gets, less than the programs its commands leave behind run.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(15));

/**
 * A shell that runs a script, with no standard input.
 */
const shell = (script: string) => {
  return ChildProcess.make('sh', ['-c', script], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });
};

// A live clock, since the programs are real ones.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('runProcessUntilExit', (it) => {
  it.effect(
    'returns once the command has exited, though a program it left behind holds its outputs open',
    () => {
      return Effect.gen(function* () {
        const run = yield* runProcessUntilExit(shell('sleep 25 & echo found; echo warned >&2'));

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0));
        assert.strictEqual(run.stdout, 'found\n');
        assert.strictEqual(run.stderr, 'warned\n');
      });
    },
    CASE_TIMEOUT,
  );

  // `set -m` gives the program a process group of its own, as a daemon has, so the spawner does not end it.
  it.effect(
    'returns everything a failed command wrote, more than a pipe holds, beside a daemon that holds its output open',
    () => {
      return Effect.gen(function* () {
        const run = yield* runProcessUntilExit(shell(`set -m; sleep 25 & node -e "process.stdout.write('é'.repeat(${MEBIBYTE}))"; exit 3`));

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(3));
        assert.isTrue(run.stdout === String.repeat('é', MEBIBYTE));
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'reads output cut inside a character as it is read where nothing holds it open',
    () => {
      return Effect.gen(function* () {
        const held = yield* runProcessUntilExit(shell("set -m; sleep 25 & printf 'a\\303'"));
        const closed = yield* runProcess(shell("printf 'a\\303'"));

        assert.strictEqual(held.stdout, 'a\uFFFD');
        assert.strictEqual(closed.stdout, held.stdout);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'fails with what a command wrote before a signal ended it, though a daemon holds its output open',
    () => {
      return Effect.gen(function* () {
        const failure = yield* runProcessUntilExit(shell('set -m; sleep 25 & echo before; kill -9 $$')).pipe(Effect.flip);

        assert.instanceOf(failure, ProcessSignalled);
        assert.strictEqual(failure.signal, 'SIGKILL');
        assert.strictEqual(failure.stdout, 'before\n');
      });
    },
    CASE_TIMEOUT,
  );
});
