import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { failing, printing } from '@microeinhundert/test-kit';
import { Duration, Effect, Function, pipe, String } from 'effect';

import { isEngineLeftBy } from '#src/features/engine-line/api/left-engine.ts';
import { ProcessListUnanswered } from '#src/features/engine-line/model/engine-line-failures.ts';
import { leftProgram } from '#tests/helpers/left-program.ts';
import { withScriptedProcesses } from '#tests/helpers/scripted-processes.ts';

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
      const { ended, turn } = yield* leftProgram({
        switches: ['-AgentMode'],
      });

      const isLeft = yield* isEngineLeftBy(turn);
      const signal = yield* ended;
      const isLeftAfter = yield* isEngineLeftBy(turn);

      assert.deepStrictEqual([isLeft, signal, isLeftAfter], [true, 'SIGTERM', false]);
    });
  });

  it.effect(
    'is killed where it does not end when asked, as one that hangs while it crashes',
    () => {
      return Effect.gen(function* () {
        const { ended, turn } = yield* leftProgram({
          before: "trap '' TERM;",
          switches: ['-AgentMode'],
        });

        yield* isEngineLeftBy(turn);

        const signal = yield* ended;

        assert.strictEqual(signal, 'SIGKILL');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect('is left to run where a person may attend it, an editor or a game', () => {
    return Effect.gen(function* () {
      const { isRunning, turn } = yield* leftProgram({
        switches: ['-game'],
      });

      const isLeft = yield* isEngineLeftBy(turn);
      const runs = yield* isRunning;

      assert.deepStrictEqual([isLeft, runs], [true, true]);
    });
  });

  it.effect('is none of another turn, though its name begins the same', () => {
    return Effect.gen(function* () {
      const { isRunning, turn } = yield* leftProgram({
        switches: ['-AgentMode'],
      });

      const isLeft = yield* isEngineLeftBy(pipe(turn, String.slice(0, -1)));
      const runs = yield* isRunning;

      assert.deepStrictEqual([isLeft, runs], [false, true]);
    });
  });

  // Without the switch of a run nobody attends, so that no case could ever signal a process of the host.
  it.effect.each([
    {
      isLeft: true,
      process: '2147483646',
    },
    {
      isLeft: false,
      process: '0x7FFFFFFE',
    },
    {
      isLeft: false,
      process: '2147483646.0',
    },
    {
      isLeft: false,
      process: '-2147483646',
    },
    {
      isLeft: false,
      process: '0',
    },
    {
      isLeft: false,
      process: '1',
    },
  ])('is left: $isLeft, where the process list names it by the id "$process"', ({ isLeft, process }) => {
    return Effect.gen(function* () {
      const { result } = yield* withScriptedProcesses(isEngineLeftBy('turn'), Function.constant(printing(`  ${process} UnrealEditor -game -EngineTurn=turn\n`)));

      assertSuccess(result, isLeft);
    });
  });

  it.effect('is not known, with the reason, where the system’s process list does not answer', () => {
    return Effect.gen(function* () {
      const { result } = yield* withScriptedProcesses(isEngineLeftBy('any'), Function.constant(failing('')));

      assertFailure(
        result,
        ProcessListUnanswered.make({
          message: 'it ended with exit code 1',
        }),
      );
    });
  });
});
