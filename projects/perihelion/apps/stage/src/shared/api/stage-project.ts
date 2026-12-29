import { packageRoot } from '@microeinhundert/workspaces';
import { Config, Context, Effect, Layer, Path } from 'effect';

import type { StageLayout } from '#src/shared/model/stage-layout.ts';

/**
 * Where the engine runs of every checkout of the host take their turn on the Mac, under the home folder: among the
 * caches, since a line left there by a reset host holds nothing a later run needs.
 */
const MAC_ENGINE_LINE = 'Library/Caches/Perihelion/EngineLine-3';

/**
 * The layout of the stage's Unreal project in a folder, its runs
 * taking their turn on the engine line in the given folder outside it.
 */
const stageLayoutAt = Effect.fnUntraced(function* (root: string, engineLine: string) {
  const path = yield* Path.Path;

  const layout: StageLayout = {
    automationReport: path.join(root, 'Saved/Automation/Report'),
    buildFiles: path.join(root, 'Intermediate/Build'),
    captures: path.join(root, 'Saved/Agent'),
    content: path.join(root, 'Content'),
    cookedShaders: path.join(root, 'Saved/CookGlobalShaders'),
    editorModules: path.join(root, 'Binaries/Mac/UnrealEditor.modules'),
    engineLine,
    firstRunContent: path.join(root, 'Saved/Generator/FirstRun'),
    lintDatabase: path.join(root, 'Intermediate/Lint'),
    mcpRecord: path.join(root, 'Saved/Mcp'),
    profiles: path.join(root, 'Saved/Profiling/CSV'),
    project: path.join(root, 'Perihelion.uproject'),
    root,
    runFiles: path.join(root, 'Saved/Logs/Runs'),
    savedList: path.join(root, 'Saved/Generated.txt'),
    shaders: path.join(root, 'Shaders'),
    sources: path.join(root, 'Source'),
  };

  return layout;
});

/**
 * The layout of the workspace this module belongs to, which is the Unreal
 * project, its runs taking their turn on the home folder's engine line.
 */
const make = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = yield* packageRoot(import.meta.dirname);
  const home = yield* Config.String('HOME');

  return yield* stageLayoutAt(root, path.join(home, MAC_ENGINE_LINE));
});

/**
 * The layout of a stand-in project in a folder, its runs taking their turn on a line
 * of its own below its `Saved`, so that no test waits for the host's engine runs.
 */
const standInLayoutAt = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;

  return yield* stageLayoutAt(root, path.join(root, 'Saved/EngineLine'));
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
