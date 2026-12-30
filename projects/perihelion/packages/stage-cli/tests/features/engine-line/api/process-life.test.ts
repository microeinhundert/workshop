import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { signalProcess } from '@microeinhundert/effect-kit';
import { failing, HANGING, printing, type ProcessAnswer, scriptedSpawner, signalled, type StartedProcess, UNSTARTABLE } from '@microeinhundert/test-kit';
import { Array, DateTime, Duration, Effect, Fiber, Function, Option, pipe, Ref } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { livesSince } from '#src/features/engine-line/api/process-life.ts';
import { ProcessListUnanswered } from '#src/features/engine-line/model/engine-line-failures.ts';
import { leftProgram } from '#tests/helpers/left-program.ts';
import { GONE_PROCESS, HOST_PROCESS } from '#tests/helpers/permit-files.ts';
import { withScriptedProcesses } from '#tests/helpers/scripted-processes.ts';

/**
 * The moment a process is asked about: 22 December 2026, 01:00:00 UTC.
 */
const MOMENT = pipe(DateTime.make('2026-12-22T01:00:00Z'), Option.getOrThrow, DateTime.toUtc);

/**
 * The host's own time, before which every process that runs started.
 */
const hostNow = TestClock.withLive(DateTime.now);

/**
 * Whether the host's first process lives since the moment, as the
 * process list answers for its start, and the command lines that asked.
 */
const hostLives = Effect.fnUntraced(function* (answer: ProcessAnswer) {
  const { processes, result } = yield* withScriptedProcesses(livesSince(HOST_PROCESS, MOMENT), Function.constant(answer));
  const lives = yield* Effect.fromResult(result);

  return {
    lines: Array.map(processes, ({ line }) => {
      return line;
    }),
    lives,
  };
});

layer(NodeServices.layer)('Whether a process lives since a moment', (it) => {
  it.effect('is no where no process has the id, without asking for its start', () => {
    return Effect.gen(function* () {
      const { processes, result } = yield* withScriptedProcesses(livesSince(GONE_PROCESS, MOMENT));
      const lives = yield* Effect.fromResult(result);

      assert.isFalse(lives);
      assert.deepStrictEqual(processes, []);
    });
  });

  it.effect.each([
    {
      lives: true,
      start: 'Mon Dec 21 12:30:05 2026    \n',
      when: 'before the moment',
    },
    {
      lives: true,
      start: 'Tue Dec 22 01:00:01 2026    \n',
      when: 'within a minute of the moment, as the clock may have stepped between the two',
    },
    {
      lives: false,
      start: 'Tue Dec 22 01:01:01 2026    \n',
      when: 'later than that, as a process does that was given a killed one’s id',
    },
  ])('is $lives where the process with the id started $when', ({ lives, start }) => {
    return Effect.gen(function* () {
      const host = yield* hostLives(printing(start));

      assert.deepStrictEqual(host, {
        lines: ['ps -o lstart= -p 1'],
        lives,
      });
    });
  });

  it.effect.each([
    {
      answer: failing(''),
      how: 'ends with an exit code',
      reason: 'it ended with exit code 1',
    },
    {
      answer: printing('no date\n'),
      how: 'prints no date',
      reason: 'it printed no start of process 1: no date',
    },
    {
      answer: signalled('SIGKILL'),
      how: 'is ended by a signal',
      reason: 'it was ended by SIGKILL',
    },
  ])('is not known, with the reason, where the process list $how', ({ answer, reason }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(hostLives(answer));

      deepStrictEqual(
        failure,
        ProcessListUnanswered.make({
          message: reason,
        }),
      );
    });
  });

  it.effect('is not known, with the reason, where the process list cannot be started', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(hostLives(UNSTARTABLE));

      assert.include(failure.message, 'it could not be run: ');
    });
  });

  it.effect('is not known, with the reason, where the process list has not answered after ten seconds', () => {
    return Effect.gen(function* () {
      const asking = yield* hostLives(HANGING).pipe(Effect.flip, Effect.forkChild);

      yield* TestClock.adjust(Duration.seconds(10));

      const failure = yield* Fiber.join(asking);

      deepStrictEqual(
        failure,
        ProcessListUnanswered.make({
          message: 'it had not finished after 10s',
        }),
      );
    });
  });

  it.effect('is no where the process ended while the process list was asked, which then prints nothing for it', () => {
    return Effect.gen(function* () {
      const { ended, id } = yield* leftProgram({
        switches: [],
      });

      const started = yield* Ref.make<readonly StartedProcess[]>([]);

      // Asked for the program's start, the process list finds it ended since the probe.
      const spawner = ChildProcessSpawner.make((command) => {
        return signalProcess({
          group: true,
          id,
          signal: 'SIGKILL',
        }).pipe(Effect.andThen(ended), Effect.orDie, Effect.andThen(scriptedSpawner(started, Function.constant(failing(''))).spawn(command)));
      });

      const lives = yield* livesSince(id, MOMENT).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));
      const asked = yield* Ref.get(started);

      assert.isFalse(lives);
      assert.strictEqual(asked.length, 1);
    });
  });

  it.effect('reads the start the host’s own process list prints', () => {
    return Effect.gen(function* () {
      const now = yield* hostNow;
      const start1970 = yield* DateTime.now;
      const sinceNow = yield* livesSince(HOST_PROCESS, now);
      const since1970 = yield* livesSince(HOST_PROCESS, start1970);

      assert.deepStrictEqual([sinceNow, since1970], [true, false]);
    });
  });
});
