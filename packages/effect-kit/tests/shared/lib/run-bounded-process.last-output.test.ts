import { assert, describe, it } from '@effect/vitest';
import { PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { Duration, Effect, Fiber, PlatformError, Schedule, Stream, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { ProcessLost } from '#src/shared/lib/process-failures.ts';
import { runBoundedProcess } from '#src/shared/lib/run-bounded-process.ts';
import { exitedSpawner, failingExitSpawner } from '#tests/helpers/stand-in-spawners.ts';

/**
 * The deadline of the runs, far later than any of them may end.
 */
const DEADLINE = Duration.minutes(1);

/**
 * How long the clock moves for a run to end.
 */
const PATIENCE = Duration.seconds(5);

/**
 * Lines that arrive a tenth of a second apart, without end.
 */
const LINES = Stream.fromSchedule(Schedule.spaced(Duration.millis(100))).pipe(
  Stream.map((line) => {
    return `${line}\n`;
  }),
);

/**
 * A run that reads until the exit, of a process the given spawner starts.
 */
const untilExit = (spawner: ChildProcessSpawner.ChildProcessSpawner['Service']) => {
  const command = ChildProcess.make('linter', {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  return runBoundedProcess(command, DEADLINE, {
    readUntil: 'exit',
  }).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));
};

/**
 * What an effect gives while the clock moves on, with how long it took.
 */
const timedOnClock = Effect.fnUntraced(function* <Value, Failure>(effect: Effect.Effect<Value, Failure>) {
  const running = yield* effect.pipe(Effect.timed, Effect.forkChild);

  yield* TestClock.adjust(PATIENCE);

  return yield* Fiber.join(running);
});

/**
 * What a run gives for a process that has exited, whose standard output
 * carries the given text from then on, with how long the run took.
 */
const readAfterExit = (stdout: Stream.Stream<string>) => {
  return timedOnClock(untilExit(exitedSpawner(stdout)));
};

describe('What runBoundedProcess reads after the exit', () => {
  it.effect('reads on while output still arrives, far past the time one pause may take', () => {
    return Effect.gen(function* () {
      const [, run] = yield* readAfterExit(LINES.pipe(Stream.take(10), Stream.concat(Stream.never)));

      assert.strictEqual(run.stdout, '0\n1\n2\n3\n4\n5\n6\n7\n8\n9\n');
    });
  });

  it.effect('ends a quarter of a second after the last output, though something holds it open', () => {
    return Effect.gen(function* () {
      const [took, run] = yield* readAfterExit(Stream.concat(Stream.make('found\n'), Stream.never));

      assert.strictEqual(run.stdout, 'found\n');
      assert.strictEqual(Duration.toMillis(took), 250);
    });
  });

  it.effect('ends two seconds after the exit beside a program that never stops writing', () => {
    return Effect.gen(function* () {
      const [took, run] = yield* readAfterExit(LINES);

      assert.isTrue(String.startsWith(run.stdout, '0\n1\n2\n'));
      assert.strictEqual(Duration.toMillis(took), 2000);
    });
  });

  it.effect('fails as lost at once where the exit cannot be observed, though something holds the output open', () => {
    return Effect.gen(function* () {
      const lost = PlatformError.systemError({
        _tag: 'Unknown',
        cause: new Error('Child was lost'),
        method: 'exitStatus',
        module: 'ChildProcess',
      });

      const [took, { reason }] = yield* timedOnClock(Effect.flip(untilExit(failingExitSpawner(lost, Stream.never))));

      assert.instanceOf(reason, ProcessLost);
      assert.strictEqual(reason.cause, lost);
      assert.strictEqual(Duration.toMillis(took), 0);
    });
  });
});
