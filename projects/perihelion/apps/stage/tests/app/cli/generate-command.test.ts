import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { Array, Effect } from 'effect';

import { CLEAN_RESULT_TEXT, UNCLEAN_RESULT_TEXT, withEngineResult } from '#tests/helpers/stage-fixtures.ts';
import { lastLine, refusalsOf, runStage } from '#tests/helpers/stage-runs.ts';

layer(NodeServices.layer)('Generate command', (it) => {
  it.effect('generate runs the Generator commandlet, and passes where its result file reports a clean run', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['generate'], withEngineResult(CLEAN_RESULT_TEXT));

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), 'UnrealEditor-Cmd');
      assert.include(lastLine(lines), '-run=PerihelionGenerate');
    });
  });

  it.effect('generate --only runs only the Generator steps named', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['generate', '--only', 'Materials,Map'], withEngineResult(CLEAN_RESULT_TEXT));

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), '-run=PerihelionGenerate -Only=Materials,Map -AgentMode');
    });
  });

  it.effect('generate fails with EngineRunUnclean, quoting the error, where the run logged one though the engine ended with 0', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['generate'], withEngineResult(UNCLEAN_RESULT_TEXT));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'EngineRunUnclean');
      assert.strictEqual(failure.message, 'The Generator logged 1 errors (LogPerihelionGenerate 1), though it ended with 0: LogPerihelionGenerate: The Generator failed: The engine could not save /Game/Generated/Materials/Surface.');
    });
  });

  it.effect('generate fails with EngineResultUnreadable where the run left no result file', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['generate']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'EngineResultUnreadable');
      assert.match(failure.message, /^The engine left no readable result file UnrealEditor-Cmd-1\.result\.json in .*Saved\/Logs: /u);
    });
  });

  it.effect('generate refuses an --only that is not a comma list of step names, before anything runs', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['generate', '--only', 'Map;Crowd']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.deepStrictEqual(lines, []);
      assert.match(Array.join(refusalsOf(failure), '\n'), /^InvalidValue: .*--only/u);
    });
  });
});
