import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { ByteSize, Duration, Effect, PlatformError, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ProcessLost, ProcessSignalled } from '#src/shared/lib/process-failures.ts';
import { runBoundedProcess } from '#src/shared/lib/run-bounded-process.ts';
import { runProcess } from '#src/shared/lib/run-process.ts';
import { failingOutputSpawner } from '#tests/helpers/stand-in-spawners.ts';

/**
 * More than a pipe buffer holds (64 KiB on Linux, 16 KiB elsewhere).
 */
const MEBIBYTE = ByteSize.toNumberUnsafe(ByteSize.mebibytes(1));

/**
 * How long a case gets, less than the programs its commands leave behind run.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(15));

/**
 * A shell that runs a script, with no standard input. It is bash, since the `sh` of Linux may be dash, whose `set -m`
 * does nothing without a terminal.
 */
const shell = (script: string) => {
  return ChildProcess.make('bash', ['-c', script], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });
};

/**
 * Runs a command until its exit, with a deadline past the case's own time, so that only the exit can end the run.
 */
const untilExit = (command: ChildProcess.Command) => {
  return runBoundedProcess(command, Duration.seconds(20), {
    readUntil: 'exit',
  });
};

// A live clock, since the programs are real ones.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('runBoundedProcess that reads until the exit', (it) => {
  it.effect(
    'returns once the command has exited, though a program it left behind holds its outputs open',
    () => {
      return Effect.gen(function* () {
        const run = yield* untilExit(shell('sleep 25 & echo found; echo warned >&2'));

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
        const run = yield* untilExit(shell(`set -m; sleep 25 & node -e "process.stdout.write('é'.repeat(${MEBIBYTE}))"; exit 3`));

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(3));
        assert.isTrue(run.stdout === String.repeat('é', MEBIBYTE));
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'returns the whole output of a process that fills both pipes',
    () => {
      return Effect.gen(function* () {
        const run = yield* untilExit(shell(`node -e "process.stdout.write('o'.repeat(${MEBIBYTE})); process.stderr.write('e'.repeat(${MEBIBYTE}))"`));

        assert.deepStrictEqual([run.exitCode, run.stdout.length, run.stderr.length], [ChildProcessSpawner.ExitCode(0), MEBIBYTE, MEBIBYTE]);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'reads output cut inside a character as it is read where nothing holds it open',
    () => {
      return Effect.gen(function* () {
        const held = yield* untilExit(shell("set -m; sleep 25 & printf 'a\\303'"));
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
        const { reason } = yield* untilExit(shell('set -m; sleep 25 & echo before; kill -9 $$')).pipe(Effect.flip);

        assert.instanceOf(reason, ProcessSignalled);
        assert.strictEqual(reason.signal, 'SIGKILL');
        assert.strictEqual(reason.stdout, 'before\n');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect('fails as lost at once, not at the deadline, when the output of a process that still runs cannot be read', () => {
    return Effect.gen(function* () {
      const lost = PlatformError.systemError({
        _tag: 'Unknown',
        cause: new Error('Pipe was lost'),
        method: 'stdout',
        module: 'ChildProcess',
      });

      const { reason } = yield* untilExit(shell('')).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, failingOutputSpawner(lost)), Effect.flip);

      assert.instanceOf(reason, ProcessLost);
      assert.strictEqual(reason.cause, lost);
    });
  });
});
