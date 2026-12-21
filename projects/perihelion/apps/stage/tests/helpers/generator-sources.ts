import { type FileTree, writeFiles } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * The C++ of a step of the Generator that registers it under the name, as a step's file does.
 */
const stepSource = (name: string, order: string) => {
  return `#include "Kernel/GeneratorStep.h"\n\nPERIHELION_GENERATOR_STEP(${name}, Perihelion::StepOrder::${order})\n{\n\treturn MakeValue();\n}\n`;
};

/**
 * The Generator's sources of a stand-in project, by path under its `Source/`: three steps' files, as the C++ registers
 * them, and files of the kernel that register none: the header that names the macro in its comment and defines it, and
 * a source that only includes it.
 */
export const GENERATOR_SOURCES: FileTree = {
  'PerihelionEditor/Private/Effects/EffectSystemsStep.cpp': stepSource('EffectSystems', 'Meshes'),
  'PerihelionEditor/Private/Kernel/GeneratorStep.cpp': '#include "Kernel/GeneratorStep.h"\n',
  'PerihelionEditor/Private/Kernel/GeneratorStep.h': `/**\n *\n${stepSource('ShowCollection', 'ShowCollection')}\n */\n#define PERIHELION_GENERATOR_STEP(StepName, StepOrder) \\\n`,
  'PerihelionEditor/Private/Map/StageMapStep.cpp': stepSource('StageMap', 'Map'),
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
