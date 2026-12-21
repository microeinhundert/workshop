import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, String } from 'effect';

import { StageProject } from '#src/shared/api/stage-project.ts';
import { ContentNotKept, ContentNotReproducible } from '#src/shared/model/content-failures.ts';
import { asPrinted } from '#tests/helpers/command-runs.ts';
import { GENERATOR_SWITCH } from '#tests/helpers/generated-content.ts';
import { generatingCleanly } from '#tests/helpers/generator-sources.ts';
import { type EngineWrites, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * Where `--twice` keeps the first run's `Content/`, below a project.
 */
const FIRST_RUN = 'Saved/Generator/FirstRun';

/**
 * Two runs of the Generator that save the map otherwise and the steel alike.
 */
const DIFFERING_RUNS = generatingCleanly([
  {
    'Generated/Maps/Stage.umap': 'map at 22.24.11',
    'Generated/Meshes/SM_Steel.uasset': 'steel',
  },
  {
    'Generated/Maps/Stage.umap': 'map at 22.24.44',
    'Generated/Meshes/SM_Steel.uasset': 'steel',
  },
]);

/**
 * A project in which an earlier `--twice` left its first run's copy of a file no run saves now.
 */
const keptBefore = (runs: EngineWrites): EngineWrites => {
  return (effect) => {
    return runs(
      Effect.gen(function* () {
        const path = yield* Path.Path;
        const stageProject = yield* StageProject;

        yield* Effect.orDie(
          writeFiles(path.join(stageProject.root, FIRST_RUN), {
            'Generated/Textures/T_Old.uasset': 'old',
          }),
        );

        return yield* effect;
      }),
    );
  };
};

/**
 * A project in which a file stands where the folder of the first run's copy goes.
 */
const blockedBy = (runs: EngineWrites): EngineWrites => {
  return (effect) => {
    return runs(
      Effect.gen(function* () {
        const stageProject = yield* StageProject;

        yield* Effect.orDie(
          writeFiles(stageProject.root, {
            'Saved/Generator': 'a file, not a folder',
          }),
        );

        return yield* effect;
      }),
    );
  };
};

layer(NodeServices.layer)('Generate command first run', (it) => {
  it.effect("generate --twice keeps the first run's Content/ below Saved/, and names it where the second run saved a file otherwise", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { project, result } = yield* runStage(['generate', '--twice'], DIFFERING_RUNS);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        asPrinted(
          ContentNotReproducible.make({
            message: `A second run of the Generator saved 1 file of Content/ otherwise than the first (ADR 0034): Generated/Maps/Stage.umap; the first run's Content/ is kept in ${path.join(project, FIRST_RUN)}`,
          }),
        ),
      );

      const kept = yield* fileSystem.readFileString(path.join(project, FIRST_RUN, 'Generated/Maps/Stage.umap'));

      assert.strictEqual(kept, 'map at 22.24.11');
    });
  });

  it.effect('generate --twice replaces what an earlier --twice kept of its first run', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { project, result } = yield* runStage(['generate', '--twice'], keptBefore(DIFFERING_RUNS));

      yield* Effect.flip(Effect.fromResult(result));

      const keepsOld = yield* fileSystem.exists(path.join(project, FIRST_RUN, 'Generated/Textures/T_Old.uasset'));
      const keepsSteel = yield* fileSystem.exists(path.join(project, FIRST_RUN, 'Generated/Meshes/SM_Steel.uasset'));

      assert.deepStrictEqual([keepsOld, keepsSteel], [false, true]);
    });
  });

  it.effect("generate --twice fails with ContentNotKept, naming the folder, before the second run, where the first run's copy cannot be made", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { lines, project, result } = yield* runStage(['generate', '--twice'], blockedBy(DIFFERING_RUNS));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, ContentNotKept);
      assert.include(failure.message, `The first run's Content/ could not be kept in ${path.join(project, FIRST_RUN)}: `);
      assert.lengthOf(Array.filter(lines, String.includes(GENERATOR_SWITCH)), 1);
    });
  });

  it.effect('generate without --twice keeps no first run', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { project, result } = yield* runStage(['generate'], DIFFERING_RUNS);

      const keeps = yield* fileSystem.exists(path.join(project, FIRST_RUN));

      assertSuccess(result, undefined);
      assert.isFalse(keeps);
    });
  });
});
