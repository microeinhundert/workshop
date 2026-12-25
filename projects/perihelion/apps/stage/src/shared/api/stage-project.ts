import { packageRoot } from '@microeinhundert/workspaces';
import { Config, Context, Effect, Layer, Path } from 'effect';

import type { StageLayout } from '#src/shared/model/stage-layout.ts';

/**
 * Where the engine runs of every checkout of the host take their turn on the Mac, under the home folder: among the
 * caches, since a line left there by a reset host holds nothing a later run needs.
 */
const MAC_ENGINE_LINE = 'Library/Caches/Perihelion/EngineLine-3';

/**
 * Where an installed engine writes the report of every crash of its programs on the Mac, under the home folder, one
 * folder per crash, whichever project they ran (`FPaths::GameAgnosticSavedDir`).
 */
const MAC_CRASH_REPORTS = 'Library/Application Support/Epic/UnrealEngine/5.9/Saved/Crashes';

/**
 * The folders of the stage outside its project, which every checkout of the host shares.
 */
type HostFolders = Pick<StageLayout, 'crashReports' | 'engineLine'>;

/**
 * The layout of the stage's Unreal project in a folder, its runs taking their turn on the engine line and leaving their
 * crash reports in the given folders outside it.
 */
const stageLayoutAt = Effect.fnUntraced(function* (root: string, { crashReports, engineLine }: HostFolders) {
  const path = yield* Path.Path;

  const layout: StageLayout = {
    automationReport: path.join(root, 'Saved/Automation/Report'),
    buildFiles: path.join(root, 'Intermediate/Build'),
    captures: path.join(root, 'Saved/Agent'),
    content: path.join(root, 'Content'),
    crashReports,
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
    sources: path.join(root, 'Source'),
  };

  return layout;
});

/**
 * The layout of the workspace this module belongs to, which is the Unreal project, its runs taking their turn on the
 * home folder's engine line and leaving their crash reports where the engine keeps them there.
 */
const make = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = yield* packageRoot(import.meta.dirname);
  const home = yield* Config.String('HOME');

  return yield* stageLayoutAt(root, {
    crashReports: path.join(home, MAC_CRASH_REPORTS),
    engineLine: path.join(home, MAC_ENGINE_LINE),
  });
});

/**
 * The layout of a stand-in project in a folder, its runs taking their turn on a line of its own below its `Saved`, so
 * that no test waits for the host's engine runs, and its crash reports beside it, so that none reads the host's.
 */
const standInLayoutAt = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;

  return yield* stageLayoutAt(root, {
    crashReports: path.join(root, 'Saved/Crashes'),
    engineLine: path.join(root, 'Saved/EngineLine'),
  });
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
