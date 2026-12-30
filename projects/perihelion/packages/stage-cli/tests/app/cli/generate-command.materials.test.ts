import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { failing, LOST, printedBy } from '@microeinhundert/test-kit';
import { Effect, FileSystem, String } from 'effect';

import { EngineRunFailed, EngineRunUnfinished } from '#src/features/engine-runs/model/engine-run-failures.ts';
import { MaterialsBroken } from '#src/features/generator/model/content-failures.ts';
import { CLEAN_RESULT_TEXT, runFilesStem, withEngineResult, withRunLog } from '#tests/helpers/agent-runs.ts';
import { type GeneratedContent, GENERATOR_SWITCH, withGeneratedContent } from '#tests/helpers/generated-content.ts';
import { VERTEX_FACTORY_ERROR, VERTEX_FACTORY_LOG } from '#tests/helpers/material-logs.ts';
import { passingTools } from '#tests/helpers/scripted-processes.ts';
import { type EngineWrites, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * The failure of a run whose confetti does not compile.
 */
const CONFETTI_MESSAGE = `The material M_Confetti does not compile for the Mac:\n\n${VERTEX_FACTORY_ERROR}`;

/**
 * A stand-in engine whose runs of the Generator save the given files, run by run, and write the log.
 */
const generatingWithLog = (runs: readonly [GeneratedContent, ...GeneratedContent[]], log: string): EngineWrites => {
  return (effect) => {
    return withGeneratedContent(runs)(withEngineResult(CLEAN_RESULT_TEXT)(withRunLog(log)(effect)));
  };
};

/**
 * Answers as the tools that pass, but for the runs of the Generator from the
 * given one on, which end with 1, as the commandlet does where a step fails.
 */
const failingFrom = (first: number) => {
  let runs = 0;

  return (line: string) => {
    if (!String.includes(line, GENERATOR_SWITCH)) {
      return passingTools();
    }

    runs += 1;

    if (runs < first) {
      return passingTools();
    }

    return failing('');
  };
};

layer(NodeServices.layer)('Generate command where a material does not compile', (it) => {
  it.effect('names the log of the run on standard error, and ends with the material’s name and the compiler’s errors', () => {
    return Effect.gen(function* () {
      const { errorText, value } = yield* printedBy(runStage(['generate'], generatingWithLog([{}], VERTEX_FACTORY_LOG), failingFrom(1)));
      const stem = yield* runFilesStem(value.project, 'generator');

      assertFailure(
        value.result,
        MaterialsBroken.make({
          message: CONFETTI_MESSAGE,
        }),
      );
      assert.strictEqual(errorText, `The run’s log: ${stem}.log\n\nERROR\n  ${CONFETTI_MESSAGE}`);
    });
  });

  it.effect('with --twice tells the errors of the second run, whose Content/ and list stay beside the first run’s copy', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const file = 'Generated/Meshes/SM_Truss.uasset';

      const { project, result } = yield* runStage(
        ['generate', '--twice'],
        generatingWithLog(
          [
            {
              [file]: 'first',
            },
            {
              [file]: 'second',
            },
          ],
          VERTEX_FACTORY_LOG,
        ),
        failingFrom(2),
      );

      const texts = yield* Effect.forEach(
        [`Content/${file}`, `Saved/Generator/FirstRun/${file}`, 'Saved/Generated.txt'],
        (name) => {
          return fileSystem.readFileString(`${project}/${name}`);
        },
        {
          concurrency: 1,
        },
      );

      assertFailure(
        result,
        MaterialsBroken.make({
          message: CONFETTI_MESSAGE,
        }),
      );
      assert.deepStrictEqual(texts, ['second', 'first', `${file}\n`]);
    });
  });

  it.effect('tells a run that may still go on as such, whatever its log holds', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['generate'], generatingWithLog([{}], VERTEX_FACTORY_LOG), (line) => {
        if (String.includes(line, GENERATOR_SWITCH)) {
          return LOST;
        }

        return passingTools();
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, EngineRunUnfinished);
    });
  });

  it.effect('ends as before where the log tells of no material, or there is none', () => {
    return Effect.gen(function* () {
      const other = '[2026.12.28-10.13.13:986][  0]LogPerihelionGenerate: Error: The step Meshes failed: The engine could not save /Game/Generated/Meshes/SM_Truss.\n';
      const logged = yield* runStage(['generate'], generatingWithLog([{}], other), failingFrom(1));
      const unlogged = yield* runStage(['generate'], withGeneratedContent([{}]), failingFrom(1));

      const failure = EngineRunFailed.make({
        exitCode: 1,
        message: 'The Generator ended with exit code 1',
      });

      assertFailure(logged.result, failure);
      assertFailure(unlogged.result, failure);
    });
  });
});
