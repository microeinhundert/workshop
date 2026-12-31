import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { printedBy } from '@microeinhundert/test-kit';
import { Effect, String } from 'effect';

import { EngineRunFailed } from '#src/features/engine-runs/model/engine-run-failures.ts';
import { runFilesStem, withRunLog } from '#tests/helpers/agent-runs.ts';
import { ASSERTION_CRASH_LOG } from '#tests/helpers/crash-logs.ts';
import { CRASHED, withCrashResult } from '#tests/helpers/crash-results.ts';
import { passingTools } from '#tests/helpers/scripted-processes.ts';
import { type EngineWrites, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * What `bench` prints and how it ends in an engine that crashes once it has written what is given.
 */
const crashingAfter = (engineWrites: EngineWrites) => {
  return printedBy(
    runStage(['bench', '--variant', 'base', '--variant', 'Perihelion.Air.Haze=0'], engineWrites, (line) => {
      if (String.includes(line, '-AgentMode')) {
        return CRASHED;
      }

      return passingTools();
    }),
  );
};

layer(NodeServices.layer)('Bench command, where the engine crashes', (it) => {
  it.effect('bench names the cause, the stage’s first frame and the log on standard error, and ends with the engine’s code', () => {
    return Effect.gen(function* () {
      const { errorText, value } = yield* crashingAfter(withRunLog(ASSERTION_CRASH_LOG));
      const stem = yield* runFilesStem(value.project, 'bench');
      const failure = yield* Effect.flip(Effect.fromResult(value.result));

      deepStrictEqual(
        failure,
        EngineRunFailed.make({
          exitCode: 3,
          message: 'The bench ended with exit code 3',
        }),
      );
      assert.strictEqual(
        errorText,
        unindent`
          The engine crashed:
          Assertion failed: (Index >= 0) & (Index < ArrayNum) [File:Runtime/Core/Public/Containers/Array.h] [Line: 1311]
          Array index out of bounds: 11 into an array of size 0
          at FFlashWarningInputSpec::Click(TSharedRef<SWidget, (ESPMode)1> const&)
          The run’s log: ${stem}.log
        `,
      );
    });
  });

  it.effect('bench names the result file of a crash its log does not tell of', () => {
    return Effect.gen(function* () {
      const { errorText, value } = yield* crashingAfter(withCrashResult);
      const stem = yield* runFilesStem(value.project, 'bench');

      assert.strictEqual(errorText, `The engine crashed:\nThe run’s result: ${stem}.result.json\nThe run’s log: ${stem}.log`);
    });
  });
});
