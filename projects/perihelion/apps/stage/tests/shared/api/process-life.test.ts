import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { failing, HANGING, printing, type ProcessAnswer, UNSTARTABLE } from '@microeinhundert/test-kit';
import { Array, DateTime, Duration, Effect, Fiber, Function, Option, pipe } from 'effect';
import { TestClock } from 'effect/testing';

import { livesSince } from '#src/shared/api/process-life.ts';
import { GONE_PROCESS, HOST_PROCESS } from '#tests/helpers/permit-files.ts';
import { withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';

/**
 * The moment a process is asked about: 22 December 2026, 01:00:00 UTC.
 */
const MOMENT = pipe(DateTime.make('2026-12-22T01:00:00Z'), Option.getOrThrow, DateTime.toUtc);

/**
 * The host's own time, before which every process that runs started.
 */
const hostNow = TestClock.withLive(DateTime.now);

/**
 * Whether the host's first process lives since the moment, as the process list answers for its start, and the command
 * lines that asked.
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
    },
    {
      answer: printing('no date'),
      how: 'prints no date',
    },
    {
      answer: UNSTARTABLE,
      how: 'cannot be started',
    },
  ])('is yes where the process list $how, since the process then counts as the same', ({ answer }) => {
    return Effect.gen(function* () {
      const { lives } = yield* hostLives(answer);

      assert.isTrue(lives);
    });
  });

  it.effect('is yes where the process list has not answered after ten seconds', () => {
    return Effect.gen(function* () {
      const asking = yield* Effect.forkChild(hostLives(HANGING));

      yield* TestClock.adjust(Duration.seconds(10));

      const { lives } = yield* Fiber.join(asking);

      assert.isTrue(lives);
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
