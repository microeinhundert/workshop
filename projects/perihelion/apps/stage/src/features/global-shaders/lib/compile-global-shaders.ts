import { Array, Effect, FileSystem, Function, Option, pipe } from 'effect';

import { typesMissingFrom } from '#src/features/global-shaders/api/cooked-shaders.ts';
import { GlobalShadersBroken, GlobalShadersNotCompiled, ShaderSourcesUnusable } from '#src/features/global-shaders/model/global-shader-failures.ts';
import { shaderErrorsOf } from '#src/features/global-shaders/model/shader-errors.ts';
import { requireRegisteredShaders } from '#src/features/global-shaders/model/shader-registrations.ts';
import { cppSourcesIn } from '#src/shared/api/cpp-sources.ts';
import { inEngineTurn } from '#src/shared/api/engine-line.ts';
import { readRunLog } from '#src/shared/api/engine-log.ts';
import { clearEngineOutput } from '#src/shared/api/engine-output.ts';
import { runEngineInto } from '#src/shared/api/engine-result.ts';
import { runFilesOf } from '#src/shared/api/run-files.ts';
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
 * Fails with the compiler's errors where the log of a run that failed holds any (`GlobalShadersBroken`), and else with
 * the run's own failure.
 */
const failWithErrorsIn = Effect.fnUntraced(function* <Failure>(failure: Failure, file: string) {
  const log = yield* Effect.option(readRunLog(file));

  const broken = pipe(
    Option.flatMap(log, shaderErrorsOf),
    Option.map((errors) => {
      return GlobalShadersBroken.make({
        message: `The global shaders do not compile for the Mac:\n\n${errors}`,
      });
    }),
  );

  return yield* pipe(broken, Option.getOrElse(Function.constant(failure)), Effect.fail);
});

/**
 * Runs the commandlet to a clean end. Fails with `GlobalShadersBroken` where it ends otherwise and its log holds errors
 * of the compiler, and else as `runEngineInto` does; a run that may still go on (`EngineRunUnfinished`) says so
 * whatever its log holds.
 */
const cook = Effect.fnUntraced(function* (run: EngineRun) {
  const files = yield* runFilesOf(run);

  yield* runEngineInto(run, files).pipe(
    Effect.catchTag(['EngineResultUnreadable', 'EngineRunFailed', 'EngineRunSignalled', 'EngineRunTimedOut', 'EngineRunUnclean'], (failure) => {
      return failWithErrorsIn(failure, files.log);
    }),
  );
});

/**
 * Fails with `GlobalShadersNotCompiled` where the engine's output, which the run itself has written, holds no shader of
 * one of the types, or cannot be read.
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
    yield* cook(run);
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
