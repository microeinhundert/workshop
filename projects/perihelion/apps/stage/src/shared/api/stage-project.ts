import { packageRoot } from '@microeinhundert/workspaces';
import { Context, Effect, Layer, Path } from 'effect';

import type { StageLayout } from '#src/shared/model/stage-layout.ts';

/**
 * The layout of the stage's Unreal project in a folder.
 */
const stageLayoutAt = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;

  const layout: StageLayout = {
    automationReport: path.join(root, 'Saved/Automation/Report'),
    editorModules: path.join(root, 'Binaries/Mac/UnrealEditor.modules'),
    mcpRecord: path.join(root, 'Saved/Mcp'),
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
 * The stage's Unreal project, which the commands build and run: this workspace's own folder
 * ({@link StageProject.layerNoDeps}), or a stand-in project in another folder ({@link StageProject.layerAt}).
 */
export class StageProject extends Context.Service<StageProject>()('@microeinhundert/perihelion-stage/shared/api/stage-project/StageProject', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);

  /**
   * The Unreal project in the given folder, for a test's stand-in project.
   */
  static readonly layerAt = (root: string) => {
    return Layer.effect(this, stageLayoutAt(root));
  };
}
