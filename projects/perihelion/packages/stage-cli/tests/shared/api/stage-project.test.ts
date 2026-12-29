import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { failingFileSystem, temporaryDirectory } from '@microeinhundert/test-kit';
import { ConfigProvider, Effect, FileSystem, Layer } from 'effect';

import { checkStageProject, StageProject } from '#src/shared/api/stage-project.ts';
import { StageProjectMissing } from '#src/shared/model/stage-project-failures.ts';
import { stageWorkspace } from '#tests/helpers/stage-workspace.ts';

/**
 * The stage project in a folder, as on a Mac whose home folder is a stand-in's.
 */
const macStageIn = (folder: string) => {
  return StageProject.layerIn(folder).pipe(
    Layer.provide(
      ConfigProvider.layer(
        ConfigProvider.fromEnv({
          env: {
            HOME: '/Users/stand-in',
          },
        }),
      ),
    ),
  );
};

/**
 * The project of the stage itself.
 */
const MAC_STAGE = Layer.unwrap(Effect.map(stageWorkspace, macStageIn)).pipe(Layer.provideMerge(NodeServices.layer));

layer(MAC_STAGE)('The stage project', (it) => {
  it.effect('keeps the own log and result file of each run the commands read in the project’s Saved/Logs/Runs, apart from the home folder’s log folders every checkout’s runs share', () => {
    return Effect.gen(function* () {
      const workspace = yield* stageWorkspace;
      const { root, runFiles } = yield* StageProject;

      assert.strictEqual(root, workspace);
      assert.strictEqual(runFiles, `${root}/Saved/Logs/Runs`);
    });
  });

  it.effect('keeps the engine line in the home folder’s caches, where every checkout of the host finds the same line, in a folder of its protocol’s version, so that no checkout of another version reads its files', () => {
    return Effect.gen(function* () {
      const { engineLine } = yield* StageProject;

      assert.strictEqual(engineLine, '/Users/stand-in/Library/Caches/Perihelion/EngineLine-3');
    });
  });

  it.effect('is found in the folder that holds the Unreal project', () => {
    return checkStageProject;
  });

  it.effect('is not found in a folder without the Unreal project, even below one that holds it', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'Perihelion.uproject': '{}',
        'Source/Beats.h': '',
      });

      const failure = yield* checkStageProject.pipe(provideBuilt(macStageIn(`${folder}/Source`)), Effect.flip);

      assert.instanceOf(failure, StageProjectMissing);
      assert.include(failure.message, `${folder}/Source holds no Perihelion.uproject`);
    });
  });

  it.effect('is told apart from one that is missing where its folder cannot be read', () => {
    return Effect.gen(function* () {
      const { root } = yield* StageProject;
      const failure = yield* checkStageProject.pipe(Effect.provideService(FileSystem.FileSystem, failingFileSystem('exists', 'PermissionDenied')), Effect.flip);

      assert.strictEqual(failure.message, `${root} could not be searched for Perihelion.uproject, the stage's Unreal project: PermissionDenied: FileSystem.exists`);
    });
  });
});
