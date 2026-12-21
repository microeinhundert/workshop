import { assert, describe, it } from '@effect/vitest';
import { PROCESS_GRACE, ProcessLost, ProcessNotStarted, ProcessSignalled, ProcessTimedOut, ProcessUnfinished, runBoundedProcess, runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Exit, Fiber, Option, PlatformError, Ref } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { unobservedExit } from '#src/shared/lib/process-exits.ts';
import {
  failing,
  HANGING,
  hangingSpawner,
  LOST,
  lostSpawner,
  pausingSpawner,
  printing,
  printingSpawner,
  recordingSpawner,
  recordingStandIn,
  scriptedSpawner,
  signalled,
  signalledSpawner,
  standInSpawner,
  type StartedProcess,
  unspawnableSpawner,
  UNSTARTABLE,
  withoutShell,
} from '#src/shared/lib/scripted-processes.ts';

/**
 * A command no program runs.
 */
const COMMAND = ChildProcess.make('tool', ['--flag', 'value'], {
  forceKillAfter: PROCESS_GRACE,
  stdin: 'ignore',
});

/**
 * The deadline a bounded run gets.
 */
const DEADLINE = Duration.seconds(5);

/**
 * A bounded run of the command under the spawner.
 */
const boundedRun = (spawner: ChildProcessSpawner.ChildProcessSpawner['Service']) => {
  return runBoundedProcess(COMMAND, DEADLINE).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));
};

/**
 * A run of the command under the spawner, to its end.
 */
const plainRun = (command: ChildProcess.Command, spawner: ChildProcessSpawner.ChildProcessSpawner['Service']) => {
  return runProcess(command).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));
};

/**
 * The failure of a bounded run under the spawner, which a test advances the test clock past the deadline for.
 */
const failedRun = (spawner: ChildProcessSpawner.ChildProcessSpawner['Service']) => {
  return boundedRun(spawner).pipe(Effect.flip);
};

describe('Scripted processes', () => {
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

    it.effect('ends as lost for a process whose exit cannot be observed', () => {
      return Effect.gen(function* () {
        const unobserved = PlatformError.systemError({
          _tag: 'Unknown',
          method: 'exitCode',
          module: 'ChildProcess',
        });

        const spawner = unobserved.pipe(unobservedExit, (exit) => {
          return standInSpawner(exit);
        });

        const failure = yield* failedRun(spawner);

        assert.instanceOf(failure.reason, ProcessLost);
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

  describe('a scripted spawner', () => {
    it.effect('answers each command by its line and records what it started', () => {
      return Effect.gen(function* () {
        const started = yield* Ref.make<readonly StartedProcess[]>([]);

        const spawner = scriptedSpawner(started, (line) => {
          if (line !== 'tool --flag value') {
            return failing('no such tool');
          }

          return printing('ok');
        });

        const other = ChildProcess.make('other', [], {
          cwd: '/work',
          forceKillAfter: PROCESS_GRACE,
          stdin: 'ignore',
        });

        const first = yield* plainRun(COMMAND, spawner);
        const second = yield* plainRun(other, spawner);
        const recorded = yield* Ref.get(started);

        const lines = Array.map(recorded, ({ line }) => {
          return line;
        });

        assert.deepStrictEqual([first.exitCode, first.stdout], [0, 'ok']);
        assert.deepStrictEqual([second.exitCode, second.stderr], [1, 'no such tool']);
        assert.deepStrictEqual(lines, ['tool --flag value', 'other']);
        assert.deepStrictEqual(recorded[1]?.cwd, Option.some('/work'));
      });
    });

    it.effect('records the grace each command asks for once stopped, none for one that sets none', () => {
      return Effect.gen(function* () {
        const started = yield* Ref.make<readonly StartedProcess[]>([]);

        const spawner = scriptedSpawner(started, () => {
          return printing('');
        });

        // oxlint-disable-next-line house/require-child-process-force-kill -- the stand-in must record a command that sets no grace
        const ungraced = ChildProcess.make('plain', [], {
          stdin: 'ignore',
        });

        yield* plainRun(COMMAND, spawner);
        yield* plainRun(ungraced, spawner);

        const recorded = yield* Ref.get(started);

        const graces = Array.map(recorded, ({ forceKillAfter }) => {
          return forceKillAfter;
        });

        assert.deepStrictEqual(graces, [PROCESS_GRACE, undefined]);
      });
    });

    it.effect('fails to start the command an answer says cannot be started, and still records the attempt', () => {
      return Effect.gen(function* () {
        const started = yield* Ref.make<readonly StartedProcess[]>([]);

        const spawner = scriptedSpawner(started, (line) => {
          if (line !== 'tool --flag value') {
            return printing('ok');
          }

          return UNSTARTABLE;
        });

        const other = ChildProcess.make('other', [], {
          forceKillAfter: PROCESS_GRACE,
          stdin: 'ignore',
        });

        const failure = yield* failedRun(spawner);
        const second = yield* plainRun(other, spawner);
        const recorded = yield* Ref.get(started);

        const lines = Array.map(recorded, ({ line }) => {
          return line;
        });

        assert.instanceOf(failure.reason, ProcessNotStarted);
        assert.strictEqual(second.stdout, 'ok');
        assert.deepStrictEqual(lines, ['tool --flag value', 'other']);
      });
    });

    it.effect('starts the command an answer says is lost, whose exit is never observed', () => {
      return Effect.gen(function* () {
        const started = yield* Ref.make<readonly StartedProcess[]>([]);

        const spawner = scriptedSpawner(started, () => {
          return LOST;
        });

        const failure = yield* failedRun(spawner);
        const recorded = yield* Ref.get(started);

        assert.instanceOf(failure.reason, ProcessLost);
        assert.lengthOf(recorded, 1);
      });
    });

    it.effect('ends a process by the signal an answer names, and never ends one that hangs', () => {
      return Effect.gen(function* () {
        const started = yield* Ref.make<readonly StartedProcess[]>([]);

        const signalledSpawnerOfAnswer = scriptedSpawner(started, () => {
          return signalled('SIGKILL');
        });

        const hangingSpawnerOfAnswer = scriptedSpawner(started, () => {
          return HANGING;
        });

        const signalledRun = yield* failedRun(signalledSpawnerOfAnswer);
        const hangingRun = yield* Effect.forkChild(failedRun(hangingSpawnerOfAnswer));

        yield* TestClock.adjust(DEADLINE);

        const timedOut = yield* Fiber.join(hangingRun);

        assert.instanceOf(signalledRun.reason, ProcessSignalled);
        assert.instanceOf(timedOut.reason, ProcessTimedOut);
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
