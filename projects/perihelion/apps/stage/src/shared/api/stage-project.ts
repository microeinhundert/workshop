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
 * The folders the runs of the project log into: the editor's and the game's.
 */
interface LogFolders {
  readonly editorLogs: string;
  readonly gameLogs: string;
}

/**
 * The layout of the stage's Unreal project in a folder, its runs logging into the given folders.
 */
const stageLayoutAt = Effect.fnUntraced(function* (root: string, { editorLogs, gameLogs }: LogFolders) {
  const path = yield* Path.Path;

  const layout: StageLayout = {
    automationReport: path.join(root, 'Saved/Automation/Report'),
    captures: path.join(root, 'Saved/Agent'),
    content: path.join(root, 'Content'),
    editorLogs,
    editorModules: path.join(root, 'Binaries/Mac/UnrealEditor.modules'),
    firstRunContent: path.join(root, 'Saved/Generator/FirstRun'),
    gameLogs,
    lintDatabase: path.join(root, 'Intermediate/Lint'),
    mcpRecord: path.join(root, 'Saved/Mcp'),
    project: path.join(root, 'Perihelion.uproject'),
    root,
    savedList: path.join(root, 'Saved/Generated.txt'),
    sources: path.join(root, 'Source'),
  };

  return layout;
});

/**
 * The layout of the workspace this module belongs to, which is the Unreal project, its editor's and its game's runs
 * logging into the home folder's log folders for the project.
 */
const make = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = yield* packageRoot(import.meta.dirname);
  const home = yield* Config.String('HOME');

  return yield* stageLayoutAt(root, {
    editorLogs: path.join(home, MAC_EDITOR_LOGS),
    gameLogs: path.join(home, MAC_GAME_LOGS),
  });
});

/**
 * The layout of a stand-in project in a folder, its editor's and its game's runs logging into folders of their own
 * below its `Saved/Logs`, kept apart as on the Mac so that a test sees which folder a command reads.
 */
const standInLayoutAt = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;

  return yield* stageLayoutAt(root, {
    editorLogs: path.join(root, 'Saved/Logs/PerihelionEditor'),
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
