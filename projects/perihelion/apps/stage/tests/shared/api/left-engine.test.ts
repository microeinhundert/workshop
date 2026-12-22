import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { failing } from '@microeinhundert/test-kit';
import { Duration, Effect, Function } from 'effect';

import { isEngineLeftBy } from '#src/shared/api/left-engine.ts';
import { leftProgram } from '#tests/helpers/left-program.ts';
import { withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';

/**
 * How long the case may take whose program outlives the first signal it is sent.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(20));

// Real processes, which the test clock does not move on.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('An engine program a killed command line left', (it) => {
  it.effect('is there while it runs, and ended where it runs in agent mode, which nobody attends', () => {
    return Effect.gen(function* () {
      const program = yield* leftProgram({
        switches: ['-AgentMode'],
        turn: 'left',
      });

      const isLeft = yield* isEngineLeftBy('left');
      const signal = yield* program.ended;
      const isLeftAfter = yield* isEngineLeftBy('left');

      assert.deepStrictEqual([isLeft, signal, isLeftAfter], [true, 'SIGTERM', false]);
    });
  });

  it.effect(
    'is killed where it does not end when asked, as one that hangs while it crashes',
    () => {
      return Effect.gen(function* () {
        const program = yield* leftProgram({
          before: "trap '' TERM;",
          switches: ['-AgentMode'],
          turn: 'hung',
        });

        yield* isEngineLeftBy('hung');

        const signal = yield* program.ended;

        assert.strictEqual(signal, 'SIGKILL');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect('is left to run where a person may attend it, an editor or a game', () => {
    return Effect.gen(function* () {
      const program = yield* leftProgram({
        switches: ['-game'],
        turn: 'attended',
      });

      const isLeft = yield* isEngineLeftBy('attended');
      const runs = yield* program.isRunning;

      assert.deepStrictEqual([isLeft, runs], [true, true]);
    });
  });

  it.effect('is none of another turn', () => {
    return Effect.gen(function* () {
      const program = yield* leftProgram({
        switches: ['-AgentMode'],
        turn: 'mine',
      });

      const isLeft = yield* isEngineLeftBy('mi');
      const runs = yield* program.isRunning;

      assert.deepStrictEqual([isLeft, runs], [false, true]);
    });
  });

  it.effect('counts as running where the system’s process list does not answer', () => {
    return Effect.gen(function* () {
      const { result } = yield* withScriptedProcesses(isEngineLeftBy('any'), Function.constant(failing('')));
      const isLeft = yield* Effect.fromResult(result);

      assert.isTrue(isLeft);
    });
  });
});
