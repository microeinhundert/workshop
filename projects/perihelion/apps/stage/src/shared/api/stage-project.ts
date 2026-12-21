import { packageRoot } from '@microeinhundert/workspaces';
import { Config, Context, Effect, Layer, Path } from 'effect';

import type { StageLayout } from '#src/shared/model/stage-layout.ts';

/**
 * Where the editor's runs of the project (`PerihelionEditor`) write their logs and result files on the Mac, under the
 * home folder, rather than into the project's `Saved/Logs`.
 */
const MAC_EDITOR_LOGS = 'Library/Logs/Unreal Engine/PerihelionEditor';

/**
 * Where the game's runs of the project (`-game`) write their logs and result files on the Mac, under the home folder.
 */
const MAC_GAME_LOGS = 'Library/Logs/Perihelion';

/**
 * Where the engine runs of every checkout of the host take their turn on the Mac, under the home folder: among the
 * caches, since a line left there by a reset host holds nothing a later run needs.
 */
const MAC_ENGINE_LINE = 'Library/Caches/Perihelion/EngineLine';

/**
 * The folders outside the project that its runs write to: the editor's logs, the game's and the engine line.
 */
interface HostFolders {
  readonly editorLogs: string;
  readonly engineLine: string;
  readonly gameLogs: string;
}

/**
 * The layout of the stage's Unreal project in a folder, its runs writing into the given folders outside it.
 */
const stageLayoutAt = Effect.fnUntraced(function* (root: string, { editorLogs, engineLine, gameLogs }: HostFolders) {
  const path = yield* Path.Path;

  const layout: StageLayout = {
    automationReport: path.join(root, 'Saved/Automation/Report'),
    captures: path.join(root, 'Saved/Agent'),
    content: path.join(root, 'Content'),
    editorLogs,
    editorModules: path.join(root, 'Binaries/Mac/UnrealEditor.modules'),
    engineLine,
    firstRunContent: path.join(root, 'Saved/Generator/FirstRun'),
    gameLogs,
    lintDatabase: path.join(root, 'Intermediate/Lint'),
    mcpRecord: path.join(root, 'Saved/Mcp'),
    project: path.join(root, 'Perihelion.uproject'),
    root,
    sources: path.join(root, 'Source'),
  };

  return layout;
});

/**
 * The layout of the workspace this module belongs to, which is the Unreal project, its editor's and its game's runs
 * logging into the home folder's log folders for the project, and taking their turn on the home folder's engine line.
 */
const make = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = yield* packageRoot(import.meta.dirname);
  const home = yield* Config.String('HOME');

  return yield* stageLayoutAt(root, {
    editorLogs: path.join(home, MAC_EDITOR_LOGS),
    engineLine: path.join(home, MAC_ENGINE_LINE),
    gameLogs: path.join(home, MAC_GAME_LOGS),
  });
});

/**
 * The layout of a stand-in project in a folder, its editor's and its game's runs logging into folders of their own
 * below its `Saved/Logs`, kept apart as on the Mac so that a test sees which folder a command reads, and taking their
 * turn on a line of its own below its `Saved`, so that no test waits for the host's engine runs.
 */
const standInLayoutAt = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;

  return yield* stageLayoutAt(root, {
    editorLogs: path.join(root, 'Saved/Logs/PerihelionEditor'),
    engineLine: path.join(root, 'Saved/EngineLine'),
    gameLogs: path.join(root, 'Saved/Logs/Perihelion'),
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
