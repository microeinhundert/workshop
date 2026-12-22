import { type FileTree, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect } from 'effect';

import { StageProject } from '#src/shared/api/stage-project.ts';
import { CLEAN_RESULT_TEXT, withEngineResult } from '#tests/helpers/agent-runs.ts';
import { type GeneratedContent, withGeneratedContent } from '#tests/helpers/generated-content.ts';
import type { EngineWrites } from '#tests/helpers/stage-runs.ts';

/**
 * The C++ of a step of the Generator that registers it under the name, as a step's file does, needing the steps named
 * after its order.
 */
const stepSource = (name: string, order: string, ...needs: readonly string[]) => {
  const registration = Array.join([name, `Perihelion::StepOrder::${order}`, ...needs], ', ');

  return `#include "Kernel/GeneratorStep.h"\n\nPERIHELION_GENERATOR_STEP(${registration})\n{\n\treturn MakeValue();\n}\n`;
};

/**
 * The Generator's sources of a stand-in project, by path under its `Source/`: three steps' files, as the C++ registers
 * them, two of them with the steps they need, and files of the kernel that register none: the header that names the
 * macro in its comment and defines it, and a source that only includes it.
 */
export const GENERATOR_SOURCES: FileTree = {
  'PerihelionEditor/Private/Effects/EffectSystemsStep.cpp': stepSource('EffectSystems', 'Meshes', 'Materials'),
  'PerihelionEditor/Private/Kernel/GeneratorStep.cpp': '#include "Kernel/GeneratorStep.h"\n',
  'PerihelionEditor/Private/Kernel/GeneratorStep.h': `/**\n *\n${stepSource('ShowCollection', 'ShowCollection')}\n */\n#define PERIHELION_GENERATOR_STEP(StepName, StepOrder, ...) \\\n`,
  'PerihelionEditor/Private/Map/StageMapStep.cpp': stepSource('StageMap', 'Map', 'EffectSystems', 'Materials'),
  'PerihelionEditor/Private/Surfaces/MaterialsStep.cpp': stepSource('Materials', 'Materials'),
};

/**
 * Runs an effect in a stand-in project whose `Source/` holds the given sources of the Generator
 * ({@link GENERATOR_SOURCES} by default), written before it starts: a source that cannot be written is a defect of the
 * test.
 */
export const withGeneratorSources = (sources: FileTree = GENERATOR_SOURCES) => {
  return Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) {
    const stageProject = yield* StageProject;

    yield* Effect.orDie(writeFiles(stageProject.sources, sources));

    return yield* effect;
  });
};

/**
 * A stand-in engine whose runs of the Generator save the given files into `Content/`, run by run, and end cleanly, in a
 * project holding the Generator's sources, whose steps `--only` names.
 */
export const generatingCleanly = (runs: readonly [GeneratedContent, ...GeneratedContent[]]): EngineWrites => {
  return (effect) => {
    return withGeneratorSources()(withGeneratedContent(runs)(withEngineResult(CLEAN_RESULT_TEXT)(effect)));
  };
};
