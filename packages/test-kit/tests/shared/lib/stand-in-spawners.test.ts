import { assert, describe, it } from '@effect/vitest';
import { PROCESS_GRACE, ProcessLost, ProcessNotStarted, ProcessSignalled, ProcessTimedOut, ProcessUnfinished, runBoundedProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Exit, Fiber } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { signalledExit } from '#src/shared/lib/process-exits.ts';
import { hangingSpawner, lostSpawner, pausingSpawner, printingSpawner, recordingSpawner, recordingStandIn, signalledSpawner, unspawnableSpawner, withoutShell } from '#src/shared/lib/stand-in-spawners.ts';
import { boundedRun, COMMAND, DEADLINE, failedRun, plainRun } from '#tests/helpers/spawner-runs.ts';

describe('Stand-in spawners', () => {
  describe('a stand-in spawner, run bounded,', () => {
    it.effect('ends in the exit code and the output of a printing process', () => {
      return Effect.gen(function* () {
        const run = yield* boundedRun(printingSpawner('hello'));

        assert.strictEqual(run.exitCode, 0);
        assert.strictEqual(run.stdout, 'hello');
      });
    });

    it.effect('ends in the signal of a process a signal ends', () => {
      return Effect.gen(function* () {
        const failure = yield* failedRun(signalledSpawner);

        assert.instanceOf(failure.reason, ProcessSignalled);
      });
    });

    it.effect('ends at the deadline for a process that hangs', () => {
      return Effect.gen(function* () {
        const fiber = yield* Effect.forkChild(failedRun(hangingSpawner));

        yield* TestClock.adjust(DEADLINE);

        const failure = yield* Fiber.join(fiber);

        assert.instanceOf(failure, ProcessUnfinished);
        assert.instanceOf(failure.reason, ProcessTimedOut);
      });
    });

    it.effect('ends as not started for a spawner that cannot start the program', () => {
      return Effect.gen(function* () {
        const failure = yield* failedRun(unspawnableSpawner);

        assert.instanceOf(failure.reason, ProcessNotStarted);
      });
    });

    it.effect('builds the failure of a signalled exit code for every read of it', () => {
      return Effect.gen(function* () {
        const { exitCode } = signalledExit('SIGKILL');
        const first = yield* Effect.flip(exitCode);
        const second = yield* Effect.flip(exitCode);

        assert.strictEqual(first.reason._tag, 'Unknown');
        assert.notStrictEqual(first, second);
      });
    });

    it.effect('ends as lost for the lost spawner', () => {
      return Effect.gen(function* () {
        const failure = yield* failedRun(lostSpawner);

        assert.instanceOf(failure.reason, ProcessLost);
      });
    });

    it.effect('lets a caller interrupt a process that pauses before it hangs', () => {
      return Effect.gen(function* () {
        const pausing = pausingSpawner(Duration.minutes(10));
        const fiber = yield* Effect.forkChild(failedRun(pausing));

        yield* TestClock.adjust(Duration.seconds(1));
        yield* Fiber.interrupt(fiber);

        const exit = yield* Fiber.await(fiber);

        assert.isTrue(Exit.hasInterrupts(exit));
      });
    });
  });

  describe('the recording spawners', () => {
    it.effect('record each command as its program and arguments, over a stand-in that exits at once', () => {
      return Effect.gen(function* () {
        const { spawned, spawner } = yield* recordingStandIn;

        yield* plainRun(COMMAND, spawner);

        const commands = yield* spawned;

        assert.deepStrictEqual(commands, ['tool --flag value']);
      });
    });

    it.effect('wrap the spawner of the context', () => {
      return Effect.gen(function* () {
        const { spawned, spawner } = yield* recordingSpawner;

        yield* plainRun(COMMAND, spawner);

        const commands = yield* spawned;

        assert.deepStrictEqual(commands, ['tool --flag value']);
      }).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, printingSpawner('')));
    });
  });

  describe('without a shell', () => {
    it.effect('sh fails to start and every other command is left to the spawner of the context', () => {
      return Effect.gen(function* () {
        const shell = ChildProcess.make('sh', ['-c', 'true'], {
          forceKillAfter: PROCESS_GRACE,
          stdin: 'ignore',
        });

        const shellFailure = yield* runBoundedProcess(shell, DEADLINE).pipe(Effect.flip);
        const other = yield* runBoundedProcess(COMMAND, DEADLINE);

        assert.instanceOf(shellFailure.reason, ProcessNotStarted);
        assert.strictEqual(other.stdout, 'real');
      }).pipe(withoutShell, Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, printingSpawner('real')));
    });
  });
});
