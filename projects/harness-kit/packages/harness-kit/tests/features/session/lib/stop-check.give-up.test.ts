import { assert, layer } from '@effect/vitest';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, Ref, Tuple } from 'effect';

import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { checkOf, stopIn, subagentStopIn, touchedRepository } from '#tests/helpers/stop-check-world.ts';

layer(SESSION_STATE_LAYER)('stopCheck gives up', (it) => {
  it.effect('gives up after three blocks in a row, telling the user, and stays quiet on the states after', () => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;
      const check = checkOf('lint', state, judged);

      const answers = yield* Effect.forEach(
        ['first', 'second', 'third', 'fourth', 'fifth'],
        (current) => {
          return Effect.andThen(Ref.set(state, current), check.run(stopIn(root, true)));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(answers, (answer) => {
          return answer._tag;
        }),
        ['BlockStop', 'BlockStop', 'BlockStop', 'Context', 'Allow'],
      );
      assert.deepStrictEqual(
        answers[3],
        DecisionSchema.cases.Context.make({
          text: 'The stop check lint blocked the stop 3 times in a row and still objects, so it lets the session stop: lint sees fourth. It blocks again once it has passed; until then CI is where it runs.',
        }),
      );
    }).pipe(withEnvironment({}));
  });

  it.effect.each([
    {
      count: '0x3',
    },
    {
      count: '3e0',
    },
    {
      count: '3.',
    },
  ])('blocks where its count of blocks reads "$count", which the check never writes', ({ count }) => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;
      const sessionState = yield* SessionState;
      const stop = stopIn(root, true);

      yield* sessionState.write(stop, 'stop/lint.blocks', count);

      const answer = yield* checkOf('lint', state, judged).run(stop);

      assert.strictEqual(answer._tag, 'BlockStop');
    }).pipe(withEnvironment({}));
  });

  it.effect('a pass starts the count again, so the check blocks three more times', () => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;
      const check = checkOf('lint', state, judged);

      const answers = yield* Effect.forEach(
        ['first', 'second', 'third', 'clean', 'fourth', 'fifth', 'sixth', 'seventh'],
        (current) => {
          return Effect.andThen(Ref.set(state, current), check.run(stopIn(root, true)));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(answers, (answer) => {
          return answer._tag;
        }),
        ['BlockStop', 'BlockStop', 'BlockStop', 'Allow', 'BlockStop', 'BlockStop', 'BlockStop', 'Context'],
      );
    }).pipe(withEnvironment({}));
  });

  it.effect("counts each agent's blocks on its own, so a subagent's blocks bring the main agent no nearer to giving up", () => {
    return Effect.gen(function* () {
      const { judged, root, state } = yield* touchedRepository;
      const check = checkOf('lint', state, judged);

      const main = stopIn(root, true);
      const workerA = subagentStopIn(root, 'worker-a');
      const workerB = subagentStopIn(root, 'worker-b');

      yield* recordTouch(workerA, root);
      yield* recordTouch(workerB, root);

      const answers = yield* Effect.forEach(
        [Tuple.make(main, 'first'), Tuple.make(main, 'second'), Tuple.make(workerA, 'third'), Tuple.make(workerA, 'fourth'), Tuple.make(workerB, 'fifth'), Tuple.make(workerA, 'sixth'), Tuple.make(main, 'seventh'), Tuple.make(main, 'eighth')],
        ([stop, current]) => {
          return Effect.andThen(Ref.set(state, current), check.run(stop));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(answers, (answer) => {
          return answer._tag;
        }),
        ['BlockStop', 'BlockStop', 'BlockStop', 'BlockStop', 'BlockStop', 'BlockStop', 'BlockStop', 'Context'],
      );
    }).pipe(withEnvironment({}));
  });
});
