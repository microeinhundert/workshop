import { Array, Effect, FileSystem, Option } from 'effect';

import { inEngineTurn } from '#src/features/engine-line/api/engine-line.ts';
import { type RunEnd, runUnattended } from '#src/features/engine-runs/api/engine-process.ts';
import { explainedResult } from '#src/features/engine-runs/api/engine-result.ts';
import { globalShadersRun } from '#src/features/engine-runs/model/engine-runs.ts';
import { type CookedOutput, typesMissingFrom } from '#src/features/global-shaders/api/cooked-shaders.ts';
import { GlobalShadersBroken, GlobalShadersNotCompiled, ShaderSourcesUnusable } from '#src/features/global-shaders/model/global-shader-failures.ts';
import { shaderErrorsOf } from '#src/features/global-shaders/model/shader-errors.ts';
import { requireRegisteredShaders } from '#src/features/global-shaders/model/shader-registrations.ts';
import { cppSourcesIn } from '#src/shared/api/cpp-sources.ts';
import { clearEngineOutput } from '#src/shared/api/engine-output.ts';
import type { EnginePlatform } from '#src/shared/model/engine-platform.ts';
import type { ProjectLayout } from '#src/shared/model/project-layout.ts';
import { spokenList } from '#src/shared/model/spoken-list.ts';
import type { UnrealEngine } from '#src/shared/model/unreal-engine.ts';

/**
 * The types of the project's global shaders, as its sources register them.
 */
const shaderTypes = Effect.fnUntraced(function* ({ shaders, sources }: ProjectLayout) {
  const fileSystem = yield* FileSystem.FileSystem;

  const [texts, files] = yield* Effect.all([cppSourcesIn(sources), fileSystem.readDirectory(shaders)], {
    concurrency: 1,
  }).pipe(
    Effect.mapError((cause) => {
      return ShaderSourcesUnusable.make({
        message: `The global shaders and the C++ that registers them could not be read: ${cause.message}`,
      });
    }),
  );

  return yield* Effect.fromResult(requireRegisteredShaders(texts, files));
});

/**
 * The compiler's errors the log of a failed run holds, as the failure of the command; none where it holds none.
 */
const brokenShadersIn = ({ title }: EnginePlatform) => {
  return (log: string) => {
    return Option.map(shaderErrorsOf(log), (errors) => {
      return GlobalShadersBroken.make({
        message: `The global shaders do not compile for ${title}:\n\n${errors}`,
      });
    });
  };
};

/**
 * Fails with `GlobalShadersNotCompiled` where the engine's output, which the run
 * itself has written, holds no shader of one of the types, or cannot be read.
 */
const checkCooked = Effect.fnUntraced(function* (output: CookedOutput, types: readonly string[]) {
  const { title } = output.platform;

  const missing = yield* typesMissingFrom(output, types).pipe(
    Effect.mapError((cause) => {
      return GlobalShadersNotCompiled.make({
        message: `The engine ended cleanly but left no global shaders of ${title} to read: ${cause.message}`,
      });
    }),
  );

  if (Array.isReadonlyArrayNonEmpty(missing)) {
    return yield* GlobalShadersNotCompiled.make({
      message: `The engine ended cleanly but compiled no shader of ${spokenList(missing, 'or')} for ${title}: its ShouldCompilePermutation or a setting in Config/ switches it off there, or the build is older than Source/ (\`npm run unreal:build\`).`,
    });
  }
});

/**
 * The proof of a run of the commandlet: that it is clean, and left a shader of every type in the folder.
 */
const provenShaders = (output: CookedOutput, types: readonly string[]) => {
  return (end: RunEnd) => {
    return Effect.andThen(explainedResult(brokenShadersIn(output.platform))(end), checkCooked(output, types));
  };
};

/**
 * Compiles the project's global shaders for this system with the engine's commandlet, which draws nothing, and passes
 * on how many there are, once each is in the output of this very run: the engine ends with 0 whatever it left out.
 * That output, 200 MB nothing else reads, is removed before the run and after it. Fails with `GlobalShadersBroken`,
 * naming the compiler's errors, where one does not compile, with `GlobalShadersNotCompiled` where one was left out,
 * and with `ShaderSourcesUnusable`, before the engine starts, where the sources do not say which there are.
 */
export const compileGlobalShaders = Effect.fn('compileGlobalShaders')(function* (engine: UnrealEngine, stage: ProjectLayout) {
  const types = yield* shaderTypes(stage);
  const run = globalShadersRun(engine, stage);

  const output: CookedOutput = {
    folder: stage.cookedShaders,
    platform: engine.platform,
  };

  const compiled = runUnattended(run, provenShaders(output, types));

  // The output goes in the same turn, since every such run of the checkout writes the same folder.
  yield* inEngineTurn(run.title, Effect.ensuring(compiled, Effect.ignore(clearEngineOutput(stage.cookedShaders))));

  return Array.length(types);
});
