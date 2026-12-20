import { packageRoot } from '@microeinhundert/workspaces';
import { Config, Context, Effect, Layer, Path } from 'effect';

import type { StageLayout } from '#src/shared/model/stage-layout.ts';

/**
 * Where the editor's runs of the project (`PerihelionEditor`) write their logs and result files on the Mac, under the
 * home folder, rather than into the project's `Saved/Logs`.
 */
const MAC_EDITOR_LOGS = 'Library/Logs/Unreal Engine/PerihelionEditor';

/**
 * The layout of the stage's Unreal project in a folder, its editor's runs logging into the given folder.
 */
const stageLayoutAt = Effect.fnUntraced(function* (root: string, editorLogs: string) {
  const path = yield* Path.Path;

  const layout: StageLayout = {
    automationReport: path.join(root, 'Saved/Automation/Report'),
    captures: path.join(root, 'Saved/Agent'),
    content: path.join(root, 'Content'),
    editorLogs,
    editorModules: path.join(root, 'Binaries/Mac/UnrealEditor.modules'),
    lintDatabase: path.join(root, 'Intermediate/Lint'),
    mcpRecord: path.join(root, 'Saved/Mcp'),
    project: path.join(root, 'Perihelion.uproject'),
    root,
  };

  return layout;
});

/**
 * The layout of the workspace this module belongs to, which is the Unreal project, its editor's runs logging into the
 * home folder's log folder for the project.
 */
const make = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = yield* packageRoot(import.meta.dirname);
  const home = yield* Config.String('HOME');

  return yield* stageLayoutAt(root, path.join(home, MAC_EDITOR_LOGS));
});

/**
 * The layout of a stand-in project in a folder, its editor's runs logging into its `Saved/Logs`, as the engine logs on
 * platforms other than the Mac.
 */
const standInLayoutAt = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;

  return yield* stageLayoutAt(root, path.join(root, 'Saved/Logs'));
});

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
    return Layer.effect(this, standInLayoutAt(root));
  };
}
