import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { Array, Effect, Predicate, String } from 'effect';

import { type GeneratedContent, REMOVED, withGeneratedContent } from '#tests/helpers/generated-content.ts';
import { CLEAN_RESULT_TEXT, UNCLEAN_RESULT_TEXT, withEngineResult } from '#tests/helpers/stage-fixtures.ts';
import { type EngineWrites, lastLine, refusalsOf, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * A stand-in engine whose runs of the Generator save the given files into `Content/`, run by run, and end cleanly.
 */
const generatingCleanly = (runs: readonly [GeneratedContent, ...GeneratedContent[]]): EngineWrites => {
  return (effect) => {
    return withGeneratedContent(runs)(withEngineResult(CLEAN_RESULT_TEXT)(effect));
  };
};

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

  it.effect('generate --twice runs the Generator twice, and passes where the second run saves every file of Content/ byte for byte as the first', () => {
    return Effect.gen(function* () {
      const content = {
        'Generated/Maps/Stage.umap': 'map',
        'Generated/Meshes/SM_Truss.uasset': 'truss',
      };

      const { lines, result } = yield* runStage(['generate', '--twice'], generatingCleanly([content, content]));

      assertSuccess(result, undefined);
      assert.lengthOf(Array.filter(lines, String.includes('-run=PerihelionGenerate')), 2);
    });
  });

  it.effect('generate --twice fails with ContentNotReproducible, naming every file the second run saved otherwise or added, where the first run left the rest in place', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['generate', '--twice'],
        generatingCleanly([
          {
            'Generated/Maps/Stage.umap': 'map at 22.24.11',
            'Generated/Meshes/SM_Steel.uasset': 'steel',
            'Generated/Meshes/SM_Truss.uasset': 'truss',
            'Generated/Textures/T_Old.uasset': 'old',
          },
          {
            'Generated/Maps/Stage.umap': 'map at 22.24.44',
            'Generated/Meshes/SM_Steel.uasset': 'steel',
            'Generated/Meshes/SM_Truss.uasset': 'truss of another guid',
            'Generated/Textures/T_New.uasset': 'new',
          },
        ]),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ContentNotReproducible');
      assert.strictEqual(failure.message, 'A second run of the Generator saved 3 files of Content/ otherwise than the first (ADR 0034): Generated/Maps/Stage.umap, Generated/Meshes/SM_Truss.uasset, Generated/Textures/T_New.uasset');
    });
  });

  it.effect('generate --twice fails with ContentNotReproducible, naming the one file the second run removed', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['generate', '--twice'],
        generatingCleanly([
          {
            'Generated/Maps/Stage.umap': 'map',
            'Generated/Textures/T_Old.uasset': 'old',
          },
          {
            'Generated/Maps/Stage.umap': 'map',
            'Generated/Textures/T_Old.uasset': REMOVED,
          },
        ]),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ContentNotReproducible');
      assert.strictEqual(failure.message, 'A second run of the Generator saved 1 file of Content/ otherwise than the first (ADR 0034): Generated/Textures/T_Old.uasset');
    });
  });

  it.effect('generate --twice fails with ContentNotReproducible, naming every file only the first run saved, where the second run leaves Content/ empty', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['generate', '--twice'],
        generatingCleanly([
          {
            'Generated/Maps/Stage.umap': 'map',
            'Generated/Meshes/SM_Truss.uasset': 'truss',
          },
          {
            'Generated/Maps/Stage.umap': REMOVED,
            'Generated/Meshes/SM_Truss.uasset': REMOVED,
          },
        ]),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ContentNotReproducible');
      assert.strictEqual(failure.message, 'A second run of the Generator saved no file of Content/, where the first saved 2 files (ADR 0034): only the first run saved Generated/Maps/Stage.umap, Generated/Meshes/SM_Truss.uasset');
    });
  });

  it.effect('generate --twice fails with ContentNotSaved where the run saved nothing into Content/, which two empty listings would pass as the same', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['generate', '--twice'], generatingCleanly([{}]));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ContentNotSaved');
      assert.match(failure.message, /^The Generator saved no file into .*\/Content to set beside a second run's: /u);
      assert.lengthOf(Array.filter(lines, String.includes('-run=PerihelionGenerate')), 1);
    });
  });

  it.effect('generate --twice runs the second run with the same --only, and checks Xcode and the build once', () => {
    return Effect.gen(function* () {
      const content = {
        'Generated/Maps/Stage.umap': 'map',
      };

      const once = yield* runStage(['generate', '--only', 'Materials,Map'], generatingCleanly([content]));
      const twice = yield* runStage(['generate', '--twice', '--only', 'Materials,Map'], generatingCleanly([content, content]));
      const isGenerator = String.includes('-run=PerihelionGenerate');
      const generatorRuns = Array.filter(twice.lines, isGenerator);

      assertSuccess(twice.result, undefined);
      assert.lengthOf(generatorRuns, 2);
      assert.isTrue(Array.every(generatorRuns, String.includes('-run=PerihelionGenerate -Only=Materials,Map -AgentMode')));
      assert.lengthOf(Array.filter(twice.lines, Predicate.not(isGenerator)), Array.length(Array.filter(once.lines, Predicate.not(isGenerator))));
    });
  });

  it.effect('generate fails with EngineRunUnclean, quoting the error, where the run logged one though the engine ended with 0', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['generate'], withEngineResult(UNCLEAN_RESULT_TEXT));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'EngineRunUnclean');
      assert.strictEqual(failure.message, 'The Generator logged 1 error (LogPerihelionGenerate 1), though it ended with 0: LogPerihelionGenerate: The Generator failed: The engine could not save /Game/Generated/Materials/Surface.');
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
