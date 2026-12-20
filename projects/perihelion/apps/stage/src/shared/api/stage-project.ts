import { packageRoot } from '@microeinhundert/workspaces';
import { Context, Effect, Layer, Path } from 'effect';

import type { StageLayout } from '#src/shared/model/stage-layout.ts';

/**
 * The layout of the stage's Unreal project in a folder.
 */
export const stageLayoutAt = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;

  const layout: StageLayout = {
    editorModules: path.join(root, 'Binaries/Mac/UnrealEditor.modules'),
    project: path.join(root, 'Perihelion.uproject'),
    root,
  };

  return layout;
});

/**
 * The layout of the workspace this module belongs to, which is the Unreal project.
 */
const make = Effect.flatMap(packageRoot(import.meta.dirname), stageLayoutAt);

/**
 * The stage's Unreal project, which the commands build and run: this workspace's own folder, or a stand-in a test
 * builds with {@link stageLayoutAt}.
 */
export class StageProject extends Context.Service<StageProject>()('@microeinhundert/perihelion-stage/shared/api/stage-project/StageProject', {
  make,
}) {
  static readonly layer = Layer.effect(this, this.make);
}
