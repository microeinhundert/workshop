import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { forkUntilSleeping, HANGING } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, Function, pipe, String } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { sharedCheckout } from '#tests/helpers/shared-checkout.ts';
import { passingTools } from '#tests/helpers/stage-fixtures.ts';

/**
 * How often a run that waits looks at the engine line.
 */
const CHECK_INTERVAL = Duration.seconds(2);

/**
 * How the stand-in processes answer: the game runs until it is stopped, every other program passes.
 */
const gameRunsOn = (line: string) => {
  if (pipe(line, String.includes(' -game '))) {
    return HANGING;
  }

  return passingTools();
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('The engine line', (it) => {
  it.effect('lets one engine run of the host go at a time, telling the run that waits who is ahead of it and how long it waited', () => {
    return Effect.gen(function* () {
      const { firstRun, programs, project, run } = yield* sharedCheckout('-game', gameRunsOn);
      const game = yield* Effect.forkChild(run(['game'], Function.identity));

      yield* firstRun.reached;
      yield* firstRun.letOn;
      yield* TestClock.adjust(Duration.millis(1));

      const editor = yield* forkUntilSleeping(run(['editor'], Function.identity), CHECK_INTERVAL);

      yield* TestClock.adjust(Duration.millis(1));

      const secondEditor = yield* forkUntilSleeping(run(['editor'], Function.identity), CHECK_INTERVAL);
      const whileGame = yield* programs;

      yield* Fiber.interrupt(game);
      yield* TestClock.adjust(CHECK_INTERVAL);
      yield* Fiber.join(editor);
      yield* TestClock.adjust(CHECK_INTERVAL);
      yield* Fiber.join(secondEditor);

      const afterGame = yield* programs;
      const told = yield* TestConsole.errorLines;

      assert.deepStrictEqual([whileGame, afterGame], [['-game'], ['-game', 'UnrealEditor.app', 'UnrealEditor.app']]);
      assert.deepStrictEqual(told, [
        `Waiting for the engine line, which lets one engine run of the host go at a time: ahead of the editor is the game in ${project}.`,
        `Waiting for the engine line, which lets one engine run of the host go at a time: ahead of the editor are the game in ${project} and the editor in ${project}.`,
        // It asked a millisecond after the game did and waited 2.001 s, rounded up.
        'The editor took its turn after 3s.',
        'The editor took its turn after 4s.',
      ]);
    });
  });
});
