import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { Effect } from 'effect';
import { TestConsole } from 'effect/testing';

import { GeneratorSourceUnreadable, GeneratorStepUnknown } from '#src/shared/model/content-failures.ts';
import { CLEAN_RESULT_TEXT, withEngineResult } from '#tests/helpers/agent-runs.ts';
import { asPrinted } from '#tests/helpers/command-runs.ts';
import { GENERATOR_SWITCH } from '#tests/helpers/generated-content.ts';
import { withGeneratorSources } from '#tests/helpers/generator-sources.ts';
import { type EngineWrites, lastLine, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * A stand-in project holding the Generator's sources, whose engine runs the Generator cleanly.
 */
const sourcesGeneratingCleanly: EngineWrites = (effect) => {
  return withGeneratorSources()(withEngineResult(CLEAN_RESULT_TEXT)(effect));
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Generate command steps', (it) => {
  it.effect('generate --list prints the steps the C++ sources of the Generator register, one a line by name, and starts no process', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['generate', '--list'], withGeneratorSources());
      const printed = yield* TestConsole.logLines;

      assertSuccess(result, undefined);
      assert.deepStrictEqual(lines, []);
      assert.deepStrictEqual(printed, ['EffectSystems', 'Materials', 'StageMap']);
    });
  });

  it.effect('generate --only takes a registered step whatever its case, as the Generator matches it, and passes the names as given', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['generate', '--only', 'materials,StageMap'], sourcesGeneratingCleanly);

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), `${GENERATOR_SWITCH} -Only=materials,StageMap -AgentMode`);
    });
  });

  it.effect('generate --only fails with GeneratorStepUnknown, naming the step no source registers and the steps there are, before anything runs', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['generate', '--only', 'Materials,Map'], sourcesGeneratingCleanly);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.deepStrictEqual(lines, []);
      deepStrictEqual(
        failure,
        asPrinted(
          GeneratorStepUnknown.make({
            message: 'The Generator has no step named Map: its steps are EffectSystems, Materials and StageMap (`npm run unreal:generate -- --list`).',
          }),
        ),
      );
    });
  });

  it.effect('generate --only fails with GeneratorStepUnknown, naming every step no source registers', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['generate', '--only', 'Meshes,Materials,Map'], sourcesGeneratingCleanly);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        asPrinted(
          GeneratorStepUnknown.make({
            message: 'The Generator has no steps named Meshes and Map: its steps are EffectSystems, Materials and StageMap (`npm run unreal:generate -- --list`).',
          }),
        ),
      );
    });
  });

  it.effect('generate --list fails with GeneratorSourceUnreadable, naming the folder, where the project has no Source/', () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(['generate', '--list']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        asPrinted(
          GeneratorSourceUnreadable.make({
            message: `The Generator's sources in ${project}/Source could not be read: NotFound: FileSystem.readDirectory (${project}/Source)`,
          }),
        ),
      );
    });
  });

  it.effect('generate --only fails with GeneratorSourceUnreadable where no source registers a step, rather than refusing every name', () => {
    return Effect.gen(function* () {
      const { lines, project, result } = yield* runStage(
        ['generate', '--only', 'Materials'],
        withGeneratorSources({
          'PerihelionEditor/Private/Kernel/GeneratorStep.cpp': '#include "Kernel/GeneratorStep.h"\n',
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.deepStrictEqual(lines, []);
      deepStrictEqual(
        failure,
        asPrinted(
          GeneratorSourceUnreadable.make({
            message: `No source in ${project}/Source registers a step of the Generator with PERIHELION_GENERATOR_STEP.`,
          }),
        ),
      );
    });
  });
});
