import { assert, layer } from '@effect/vitest';
import { forkUntilSleeping, inRealTime, withEnvironment, writeFiles } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, Schedule } from 'effect';
import { TestClock } from 'effect/testing';

import type { RuleEntry } from '#src/features/config/model/policy-constructor.ts';
import { STOP_COMMAND_CONSTRUCTOR } from '#src/features/stop-command/lib/stop-command-constructor.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { blockText, stopIn } from '#tests/helpers/stop-answers.ts';
import { callsIn, touchedClone } from '#tests/helpers/stop-command-world.ts';

/**
 * The answer to a stop whose command runs for the given time in vain, by a rule built for the given entry.
 */
const answerAfter = Effect.fnUntraced(function* (time: Duration.Duration, entry: RuleEntry = {}) {
  const { root, tools } = yield* touchedClone('');

  yield* writeFiles(root, {
    'apps/web/form.ts': 'export {};',
  });

  const rule = yield* Effect.fromResult(
    STOP_COMMAND_CONSTRUCTOR.requireRule(
      {
        run: `echo started >> ${tools}/calls; exec sleep 60 # npm test`,
      },
      entry,
    ),
  );

  const stopping = yield* rule.run(stopIn(root, tools)).pipe(placedAt(root), Effect.result, forkUntilSleeping);

  // Live clock: the command is a real child process, whose start leaves a line in the log and nothing on the clock.
  yield* callsIn(tools).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(20)),
      until: Array.isReadonlyArrayNonEmpty,
    }),
    TestClock.withLive,
  );

  yield* TestClock.adjust(time);

  return yield* Effect.flatMap(Fiber.join(stopping), Effect.fromResult);
});

/**
 * Waits until a command that leaves a line in the log at each start has started the given number of times.
 */
const startedRuns = (tools: string, runs: number) => {
  return callsIn(tools).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(20)),
      until: (calls) => {
        return calls.length >= runs;
      },
    }),
    inRealTime(`start ${runs} of the command`, Duration.seconds(20)),
  );
};

layer(SESSION_STATE_LAYER)('stop-command at its time limit', (it) => {
  it.effect('starts no command once the time is up', () => {
    return Effect.gen(function* () {
      const { root, tools } = yield* touchedClone('');

      yield* writeFiles(root, {
        'apps/web/form.ts': 'export {};',
      });

      const rule = yield* Effect.fromResult(
        STOP_COMMAND_CONSTRUCTOR.requireRule(
          {
            run: `echo started >> ${tools}/calls`,
          },
          {
            timeout: Duration.zero,
          },
        ),
      );

      const decision = yield* rule.run(stopIn(root, tools)).pipe(placedAt(root));
      const calls = yield* callsIn(tools);

      assert.match(blockText(decision), /was not started before the time was up, so nothing was measured\./u);
      assert.deepStrictEqual(calls, []);
    }).pipe(withEnvironment({}));
  });

  it.effect('blocks the stop with the command and how long it had', () => {
    return Effect.gen(function* () {
      const decision = yield* answerAfter(Duration.seconds(295));

      assert.match(blockText(decision), /^The stop check `echo started .* # npm test` did not finish in the 4m 55s it had, so nothing was measured\.\nRun `echo started .* # npm test` by hand in /u);
    }).pipe(withEnvironment({}));
  });

  it.effect('gives the retry of an interrupted command what the first run left of the time', () => {
    return Effect.gen(function* () {
      const { root, tools } = yield* touchedClone('');

      yield* writeFiles(root, {
        'apps/web/form.ts': 'export {};',
      });

      const rule = yield* Effect.fromResult(
        STOP_COMMAND_CONSTRUCTOR.requireRule({
          retryOnExit: [130],
          run: `echo started >> ${tools}/calls; if [ -e ${tools}/again ]; then exec sleep 60; fi; touch ${tools}/again; while [ ! -e ${tools}/go ]; do sleep 0.02; done; exit 130`,
        }),
      );

      const stopping = yield* rule.run(stopIn(root, tools)).pipe(placedAt(root), forkUntilSleeping);

      yield* startedRuns(tools, 1);
      yield* TestClock.adjust(Duration.seconds(200));

      yield* writeFiles(tools, {
        go: '',
      });

      yield* startedRuns(tools, 2);
      yield* TestClock.adjust(Duration.seconds(95));

      const decision = yield* Fiber.join(stopping).pipe(inRealTime('the stop whose time is up'));

      assert.include(blockText(decision), 'did not finish in the 4m 55s it had');
    }).pipe(withEnvironment({}));
  });

  it.effect('has the time of the entry, and fails with the same words where the entry fails open, which lets the turn end', () => {
    return Effect.gen(function* () {
      const failure = yield* answerAfter(Duration.seconds(55), {
        failMode: 'open',
        timeout: Duration.minutes(1),
      }).pipe(Effect.flip);

      assert.match(failure.message, /^The stop check `echo started .* # npm test` did not finish in the 55s it had, so nothing was measured\.$/u);
    }).pipe(withEnvironment({}));
  });
});
