import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { forkUntilSleeping } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber } from 'effect';
import { TestClock } from 'effect/testing';

import { withCapture } from '#tests/helpers/agent-runs.ts';
import { generatingCleanly } from '#tests/helpers/generator-sources.ts';
import { sharedCheckout } from '#tests/helpers/shared-checkout.ts';
import { type EngineWrites, passingReport } from '#tests/helpers/stage-runs.ts';

/**
 * How often a command that waits looks at the engine line.
 */
const CHECK_INTERVAL = Duration.seconds(2);

/**
 * A command run beside another: its arguments and what its engine runs write.
 */
interface Beside {
  readonly args: readonly string[];
  readonly writes: EngineWrites;
}

/**
 * Runs a command in a checkout, and beside it, while its first engine run goes on, a second one that waits for it: how
 * each ended, and the engine programs that ran, in their order.
 */
const besideEachOther = Effect.fnUntraced(function* (first: Beside, second: Beside) {
  const { programs, run, standAt } = yield* sharedCheckout();
  const firstRun = yield* standAt('-AgentMode');
  const firstCommand = yield* run(first.args, first.writes).pipe(Effect.result, Effect.forkChild);

  yield* firstRun.reached;

  const secondCommand = yield* forkUntilSleeping(Effect.result(run(second.args, second.writes)), CHECK_INTERVAL);

  yield* firstRun.letOn;

  const firstResult = yield* Fiber.join(firstCommand);

  yield* TestClock.adjust(CHECK_INTERVAL);

  const secondResult = yield* Fiber.join(secondCommand);

  return {
    firstResult,
    programs: yield* programs,
    secondResult,
  };
});

/**
 * A test run in which the one Automation test passes.
 */
const TEST: Beside = {
  args: ['test'],
  writes: passingReport,
};

/**
 * A capture of the usual name with a sequence of two frames.
 */
const CAPTURE: Beside = {
  args: ['capture', '--sequence', '2'],
  writes: withCapture(),
};

/**
 * Two runs of the Generator that save the same.
 */
const GENERATE_TWICE: Beside = {
  args: ['generate', '--twice'],
  writes: generatingCleanly([
    {
      'Generated/Maps/Stage.umap': 'map',
    },
  ]),
};

layer(NodeServices.layer)('Two commands of one checkout on the engine line', (it) => {
  it.effect('test reads the report its own run wrote, though another test of the checkout begins to wait before it did', () => {
    return Effect.gen(function* () {
      const { firstResult, secondResult } = yield* besideEachOther(TEST, TEST);

      assertSuccess(firstResult, undefined);
      assertSuccess(secondResult, undefined);
    });
  });

  it.effect('capture passes on the files its own run wrote, though another capture of the name begins to wait before it did', () => {
    return Effect.gen(function* () {
      const { firstResult, secondResult } = yield* besideEachOther(CAPTURE, CAPTURE);

      assertSuccess(firstResult, undefined);
      assertSuccess(secondResult, undefined);
    });
  });

  it.effect('generate --twice keeps its turn from its first run to the comparison of the second, so no other run writes Content/ in between', () => {
    return Effect.gen(function* () {
      const { firstResult, programs, secondResult } = yield* besideEachOther(GENERATE_TWICE, CAPTURE);

      assertSuccess(firstResult, undefined);
      assertSuccess(secondResult, undefined);
      assert.deepStrictEqual(programs, ['-run=PerihelionGenerate', '-run=PerihelionGenerate', '-game']);
    });
  });
});
