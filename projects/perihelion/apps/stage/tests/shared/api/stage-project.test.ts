import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ConfigProvider, Effect, Layer } from 'effect';

import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * The workspace's own stage project, as on a Mac whose home folder is a stand-in's.
 */
const MAC_STAGE = StageProject.layerNoDeps.pipe(
  Layer.provide(
    ConfigProvider.layer(
      ConfigProvider.fromEnv({
        env: {
          HOME: '/Users/stand-in',
        },
      }),
    ),
  ),
  Layer.provide(NodeServices.layer),
);

layer(MAC_STAGE)('The stage project', (it) => {
  it.effect('keeps the own log and result file of each run the commands read in the project’s Saved/Logs/Runs, apart from the home folder’s log folders every checkout’s runs share', () => {
    return Effect.gen(function* () {
      const { root, runFiles } = yield* StageProject;

      assert.strictEqual(runFiles, `${root}/Saved/Logs/Runs`);
    });
  });

  it.effect('reads the crash reports where an installed engine keeps those of every project, in the home folder', () => {
    return Effect.gen(function* () {
      const { crashReports } = yield* StageProject;

      assert.strictEqual(crashReports, '/Users/stand-in/Library/Application Support/Epic/UnrealEngine/5.9/Saved/Crashes');
    });
  });

  it.effect('keeps the engine line in the home folder’s caches, where every checkout of the host finds the same line, in a folder of its protocol’s version, so that no checkout of another version reads its files', () => {
    return Effect.gen(function* () {
      const { engineLine } = yield* StageProject;

      assert.strictEqual(engineLine, '/Users/stand-in/Library/Caches/Perihelion/EngineLine-3');
    });
  });
});
