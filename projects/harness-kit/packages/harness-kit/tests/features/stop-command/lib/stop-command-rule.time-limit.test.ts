import { assert, layer } from '@effect/vitest';
import { forkUntilSleeping, withEnvironment, writeFiles } from '@microeinhundert/test-kit';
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
