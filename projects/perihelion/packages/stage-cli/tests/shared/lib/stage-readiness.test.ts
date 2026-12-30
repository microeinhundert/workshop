import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Effect, Path, Result } from 'effect';

import { builtStage, readyStage } from '#src/shared/lib/stage-readiness.ts';
import { EditorNotBuilt } from '#src/shared/model/stage-failures.ts';
import { withScriptedProcesses } from '#tests/helpers/scripted-processes.ts';
import { engineRoot } from '#tests/helpers/stand-in-engine.ts';
import { builtStageRoot, inStage, unbuiltStageRoot } from '#tests/helpers/stand-in-project.ts';

layer(NodeServices.layer)('Stage readiness', (it) => {
  it.effect('gives the build the engine and the project once the toolchain and the engine are there', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const engine = yield* engineRoot;
      const stage = yield* unbuiltStageRoot;

      const { result } = yield* withScriptedProcesses(
        readyStage.pipe(
          inStage(stage),
          withEnvironment({
            UNREAL_ENGINE_ROOT: engine,
          }),
        ),
      );

      const ready = yield* Effect.fromResult(result);

      assert.strictEqual(ready.stage.project, path.join(stage, 'Perihelion.uproject'));
      assert.strictEqual(ready.engine.buildScript, path.join(engine, 'Engine/Build/BatchFiles/Mac/Build.sh'));
    });
  });

  it.effect('fails with EditorNotBuilt, naming the build script, before the editor modules are built', () => {
    return Effect.gen(function* () {
      const engine = yield* engineRoot;
      const stage = yield* unbuiltStageRoot;

      const { result } = yield* withScriptedProcesses(
        builtStage.pipe(
          inStage(stage),
          withEnvironment({
            UNREAL_ENGINE_ROOT: engine,
          }),
        ),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        EditorNotBuilt.make({
          message: 'The editor modules of the stage are not built yet: run `npm run unreal:build` first.',
        }),
      );
    });
  });

  it.effect('passes once the editor modules are built', () => {
    return Effect.gen(function* () {
      const engine = yield* engineRoot;
      const stage = yield* builtStageRoot;

      const { result } = yield* withScriptedProcesses(
        builtStage.pipe(
          inStage(stage),
          withEnvironment({
            UNREAL_ENGINE_ROOT: engine,
          }),
        ),
      );

      assertSuccess(
        Result.map(result, ({ stage: built }) => {
          return built.root;
        }),
        stage,
      );
    });
  });
});
