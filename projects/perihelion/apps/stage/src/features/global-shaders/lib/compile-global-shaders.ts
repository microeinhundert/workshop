import { Array, Effect, FileSystem, Option } from 'effect';

import { typesMissingFrom } from '#src/features/global-shaders/api/cooked-shaders.ts';
import { GlobalShadersBroken, GlobalShadersNotCompiled, ShaderSourcesUnusable } from '#src/features/global-shaders/model/global-shader-failures.ts';
import { shaderErrorsOf } from '#src/features/global-shaders/model/shader-errors.ts';
import { requireRegisteredShaders } from '#src/features/global-shaders/model/shader-registrations.ts';
import { cppSourcesIn } from '#src/shared/api/cpp-sources.ts';
import { inEngineTurn } from '#src/shared/api/engine-line.ts';
import { clearEngineOutput } from '#src/shared/api/engine-output.ts';
import { runEngineExplained } from '#src/shared/api/engine-result.ts';
import type { EngineRun } from '#src/shared/model/engine-run.ts';
import { globalShadersRun } from '#src/shared/model/engine-runs.ts';
import { spokenList } from '#src/shared/model/spoken-list.ts';
import type { StageLayout } from '#src/shared/model/stage-layout.ts';
import type { UnrealEngine } from '#src/shared/model/unreal-engine.ts';

/**
 * The types of the project's global shaders, as its sources register them.
 */
const shaderTypes = Effect.fnUntraced(function* ({ shaders, sources }: StageLayout) {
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
const brokenShadersIn = (log: string) => {
  return Option.map(shaderErrorsOf(log), (errors) => {
    return GlobalShadersBroken.make({
      message: `The global shaders do not compile for the Mac:\n\n${errors}`,
    });
  });
};

/**
 * Fails with `GlobalShadersNotCompiled` where the engine's output, which the run
 * itself has written, holds no shader of one of the types, or cannot be read.
 */
const checkCooked = Effect.fnUntraced(function* (folder: string, types: readonly string[]) {
  const missing = yield* typesMissingFrom(folder, types).pipe(
    Effect.mapError((cause) => {
      return GlobalShadersNotCompiled.make({
        message: `The engine ended cleanly but left no global shaders of the Mac to read: ${cause.message}`,
      });
    }),
  );

  if (Array.isReadonlyArrayNonEmpty(missing)) {
    return yield* GlobalShadersNotCompiled.make({
      message: `The engine ended cleanly but compiled no shader of ${spokenList(missing, 'or')} for the Mac: its ShouldCompilePermutation or a setting in Config/ switches it off there, or the build is older than Source/ (\`npm run unreal:build\`).`,
    });
  }
});

/**
 * Compiles the shaders of the types in the run's own turn, since every such run of the checkout writes the same folder:
 * empties it, runs the commandlet, checks what it left and, however that ends, empties it again.
 */
const compileTypes = Effect.fnUntraced(
  function* (run: EngineRun, folder: string, types: readonly string[]) {
    yield* clearEngineOutput(folder);
    yield* runEngineExplained(run, brokenShadersIn);
    yield* checkCooked(folder, types);
  },
  (turn, _run, folder) => {
    return Effect.ensuring(turn, Effect.ignore(clearEngineOutput(folder)));
  },
);

/**
 * Compiles the project's global shaders for the Mac with the engine's commandlet, which draws nothing, and passes on
 * how many there are, once each is in the output of this very run: the engine ends with 0 whatever it left out. That
 * output, 200 MB nothing else reads, is removed before the run and after it. Fails with `GlobalShadersBroken`, naming
 * the compiler's errors, where one does not compile, with `GlobalShadersNotCompiled` where one was left out, and with
 * `ShaderSourcesUnusable`, before the engine starts, where the sources do not say which there are.
 */
export const compileGlobalShaders = Effect.fn('compileGlobalShaders')(function* (engine: UnrealEngine, stage: StageLayout) {
  const types = yield* shaderTypes(stage);
  const run = globalShadersRun(engine, stage);

  yield* inEngineTurn(run.title, compileTypes(run, stage.cookedShaders, types));

  return Array.length(types);
});
