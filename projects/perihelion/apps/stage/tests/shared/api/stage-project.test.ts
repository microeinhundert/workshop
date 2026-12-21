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
  it.effect('logs the editor’s runs and the game’s into the home folder’s log folders for the project, apart, as the engine does on the Mac', () => {
    return Effect.gen(function* () {
      const { editorLogs, gameLogs } = yield* StageProject;

      assert.deepStrictEqual([editorLogs, gameLogs], ['/Users/stand-in/Library/Logs/Unreal Engine/PerihelionEditor', '/Users/stand-in/Library/Logs/Perihelion']);
    });
  });

  it.effect('keeps the engine line in the home folder’s caches, where every checkout of the host finds the same line', () => {
    return Effect.gen(function* () {
      const { engineLine } = yield* StageProject;

      assert.strictEqual(engineLine, '/Users/stand-in/Library/Caches/Perihelion/EngineLine');
    });
  });
});
