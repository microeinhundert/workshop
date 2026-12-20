import { Effect, FileSystem } from 'effect';

import { StageProject } from '#src/shared/api/stage-project.ts';
import { locateEngine } from '#src/shared/api/unreal-install.ts';
import { verifyToolchain } from '#src/shared/api/xcode-toolchain.ts';
import { EditorNotBuilt } from '#src/shared/model/stage-failures.ts';

/**
 * The engine and the project, once Xcode and its Metal toolchain are ready and the engine root holds Unreal Engine
 * 5.9: what the build needs.
 */
export const readyStage = Effect.gen(function* () {
  yield* verifyToolchain;

  const engine = yield* locateEngine;
  const stageProject = yield* StageProject;

  return {
    engine,
    stage: stageProject,
  };
});

/**
 * The engine and the project, once {@link readyStage} holds and the project's editor modules are built: what every run
 * of the engine needs. Fails with `EditorNotBuilt`, naming the build script, where the build has not run.
 */
export const builtStage = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const ready = yield* readyStage;
  const isBuilt = yield* fileSystem.exists(ready.stage.editorModules);

  if (!isBuilt) {
    return yield* EditorNotBuilt.make({
      message: 'The editor modules of the stage are not built yet: run `npm run unreal:build` first.',
    });
  }

  return ready;
});
