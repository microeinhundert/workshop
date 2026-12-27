import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { missingAt, printedBy } from '@microeinhundert/test-kit';
import { Array, Effect, Function, Path, Predicate, String } from 'effect';

import { ContentNotReproducible, ContentNotSaved } from '#src/shared/model/content-failures.ts';
import { EngineResultUnreadable, EngineRunFailed, EngineRunUnclean } from '#src/shared/model/stage-failures.ts';
import { CLEAN_RESULT_TEXT, runFilesStem, UNCLEAN_RESULT_TEXT, withEngineResult } from '#tests/helpers/agent-runs.ts';
import { CRASHED } from '#tests/helpers/crash-results.ts';
import { GENERATOR_SWITCH, REMOVED } from '#tests/helpers/generated-content.ts';
import { generatingCleanly } from '#tests/helpers/generator-sources.ts';
import { passingTools } from '#tests/helpers/stage-fixtures.ts';
import { flagRefused, lastLine, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * Whether a line the stand-in engine was run with is a run of the Generator.
 */
const isGeneratorRun = String.includes(GENERATOR_SWITCH);

/**
 * The lines of a command's engine runs that run the Generator.
 */
const generatorRuns = (lines: readonly string[]) => {
  return Array.filter(lines, isGeneratorRun);
};

/**
 * The lines of a command's other runs: the checks of Xcode and of the build.
 */
const otherRuns = (lines: readonly string[]) => {
  return Array.filter(lines, Predicate.not(isGeneratorRun));
};

layer(NodeServices.layer)('Generate command', (it) => {
  it.effect('generate runs the Generator commandlet, and passes where its result file reports a clean run', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['generate'], withEngineResult(CLEAN_RESULT_TEXT));

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), 'UnrealEditor-Cmd');
      assert.include(lastLine(lines), GENERATOR_SWITCH);
    });
  });

  it.effect('generate names the log of a run that crashed on standard error, and ends with the engine’s code', () => {
    return Effect.gen(function* () {
      const { errorText, value } = yield* printedBy(
        runStage(['generate'], Function.identity, (line) => {
          if (isGeneratorRun(line)) {
            return CRASHED;
          }

          return passingTools();
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(value.result));
      const stem = yield* runFilesStem(value.project, 'generator');

      assert.strictEqual(errorText, `The run’s log: ${stem}.log`);
      deepStrictEqual(
        failure,
        EngineRunFailed.make({
          exitCode: 3,
          message: 'The Generator ended with exit code 3',
        }),
      );
    });
  });

  it.effect('generate --only runs only the Generator steps named', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['generate', '--only', 'Materials,StageMap'], generatingCleanly([{}]));

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), `${GENERATOR_SWITCH} -Only=Materials,StageMap -AgentMode`);
    });
  });

  it.effect('generate --twice runs the Generator twice, passes where the second run saves every file of Content/ byte for byte as the first, and ends with how many they are', () => {
    return Effect.gen(function* () {
      const content = {
        'Generated/Maps/Stage.umap': 'map',
        'Generated/Meshes/SM_Truss.uasset': 'truss',
      };

      const { logLines, value } = yield* printedBy(runStage(['generate', '--twice'], generatingCleanly([content, content])));

      assertSuccess(value.result, undefined);
      assert.lengthOf(generatorRuns(value.lines), 2);
      assert.deepStrictEqual(logLines, ['saved 2 files of Content/ alike in both runs']);
    });
  });

  it.effect('generate --twice fails with ContentNotReproducible, naming every file the second run saved otherwise, added or did not save', () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(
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

      deepStrictEqual(
        failure,
        ContentNotReproducible.make({
          message: `A second run of the Generator saved 4 files of Content/ otherwise than the first (ADR 0034): Generated/Maps/Stage.umap, Generated/Meshes/SM_Truss.uasset, Generated/Textures/T_New.uasset, Generated/Textures/T_Old.uasset; the first run's Content/ is kept in ${project}/Saved/Generator/FirstRun`,
        }),
      );
    });
  });

  it.effect('generate --twice fails with ContentNotReproducible, naming the one file the second run removed', () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(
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

      deepStrictEqual(
        failure,
        ContentNotReproducible.make({
          message: `A second run of the Generator saved 1 file of Content/ otherwise than the first (ADR 0034): Generated/Textures/T_Old.uasset; the first run's Content/ is kept in ${project}/Saved/Generator/FirstRun`,
        }),
      );
    });
  });

  it.effect("generate --twice fails with ContentNotReproducible, naming a file only the first run saved, though the second leaves the first run's copy in Content/", () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(
        ['generate', '--twice', '--only', 'Materials'],
        generatingCleanly([
          {
            'Generated/Materials/M_Brass.uasset': 'brass',
            'Generated/Materials/M_Steel.uasset': 'steel',
          },
          {
            'Generated/Materials/M_Steel.uasset': 'steel',
          },
        ]),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ContentNotReproducible.make({
          message: `A second run of the Generator saved 1 file of Content/ otherwise than the first (ADR 0034): Generated/Materials/M_Brass.uasset; the first run's Content/ is kept in ${project}/Saved/Generator/FirstRun`,
        }),
      );
    });
  });

  it.effect('generate --twice fails with ContentNotReproducible, naming every file only the first run saved, where the second run leaves Content/ empty', () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(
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

      deepStrictEqual(
        failure,
        ContentNotReproducible.make({
          message: `A second run of the Generator saved no file of Content/, where the first saved 2 files (ADR 0034): only the first run saved Generated/Maps/Stage.umap, Generated/Meshes/SM_Truss.uasset; the first run's Content/ is kept in ${project}/Saved/Generator/FirstRun`,
        }),
      );
    });
  });

  it.effect('generate --twice fails with ContentNotSaved, before a second run, where the first run saved nothing into Content/, which two empty listings would pass as the same', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { lines, project, result } = yield* runStage(['generate', '--twice'], generatingCleanly([{}]));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ContentNotSaved.make({
          message: `The Generator saved no file into ${path.join(project, 'Content')} to set beside a second run's: a run that saves nothing would pass as one that saves the same twice, so read the run's log for why it saved nothing.`,
        }),
      );
      assert.lengthOf(generatorRuns(lines), 1);
    });
  });

  it.effect('generate --twice runs the second run with the same --only, and checks Xcode and the build once', () => {
    return Effect.gen(function* () {
      const content = {
        'Generated/Maps/Stage.umap': 'map',
      };

      const once = yield* runStage(['generate', '--only', 'Materials,StageMap'], generatingCleanly([content]));
      const twice = yield* runStage(['generate', '--twice', '--only', 'Materials,StageMap'], generatingCleanly([content, content]));

      assertSuccess(once.result, undefined);
      assertSuccess(twice.result, undefined);
      assert.deepStrictEqual(Array.map(generatorRuns(twice.lines), String.includes(`${GENERATOR_SWITCH} -Only=Materials,StageMap -AgentMode`)), [true, true]);
      assert.lengthOf(otherRuns(twice.lines), otherRuns(once.lines).length);
    });
  });

  it.effect('generate fails with EngineRunUnclean, quoting the error, where the run logged one though the engine ended with 0', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['generate'], withEngineResult(UNCLEAN_RESULT_TEXT));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        EngineRunUnclean.make({
          message: 'The Generator logged 1 error (LogPerihelionGenerate 1), though it ended with 0: LogPerihelionGenerate: The Generator failed: The engine could not save /Game/Generated/Materials/Surface.',
        }),
      );
    });
  });

  it.effect('generate fails with EngineResultUnreadable where the run left no result file', () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(['generate']);
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const stem = yield* runFilesStem(project, 'generator');

      deepStrictEqual(
        failure,
        EngineResultUnreadable.make({
          message: `The engine left no readable result file ${stem}.result.json: NotFound: FileSystem.readFile (${stem}.result.json)`,
        }),
      );
    });
  });

  it.effect('generate fails with EngineResultUnreadable where the run left a result file that is not a result, rather than taking it as clean', () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(['generate'], withEngineResult('{"schema": 1, "reason": "ok"}'));
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const stem = yield* runFilesStem(project, 'generator');

      deepStrictEqual(
        failure,
        EngineResultUnreadable.make({
          message: `The engine left no readable result file ${stem}.result.json: ${missingAt(['log'])}`,
        }),
      );
    });
  });

  it.effect('generate refuses an --only that is not a comma list of step names, before anything runs', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['generate', '--only', 'Map;Crowd']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.deepStrictEqual(lines, []);
      deepStrictEqual(
        failure,
        flagRefused(['stage', 'generate'], {
          expected: 'Expected step names joined by commas, such as Materials,StageMap',
          option: 'only',
          value: 'Map;Crowd',
        }),
      );
    });
  });
});
