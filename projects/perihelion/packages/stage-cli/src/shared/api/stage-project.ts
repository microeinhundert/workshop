import { Config, Context, Effect, FileSystem, Layer, Path } from 'effect';

import { HostPlatform } from '#src/shared/api/host-platform.ts';
import type { ProjectLayout } from '#src/shared/model/project-layout.ts';
import { StageProjectMissing } from '#src/shared/model/stage-project-failures.ts';

/**
 * The layout of the stage's Unreal project in a folder, its runs
 * taking their turn on the engine line in the given folder outside it.
 */
const projectLayoutAt = Effect.fnUntraced(function* (root: string, engineLine: string) {
  const path = yield* Path.Path;
  const { name } = yield* HostPlatform;

  const layout: ProjectLayout = {
    automationReport: path.join(root, 'Saved/Automation/Report'),
    buildFiles: path.join(root, 'Intermediate/Build'),
    captures: path.join(root, 'Saved/Agent'),
    content: path.join(root, 'Content'),
    cookedShaders: path.join(root, 'Saved/CookGlobalShaders'),
    dealtSeconds: path.join(root, 'Saved/Automation/DealtSeconds.json'),
    editorModules: path.join(root, 'Binaries', name, 'UnrealEditor.modules'),
    engineLine,
    firstRunContent: path.join(root, 'Saved/Generator/FirstRun'),
    lintDatabase: path.join(root, 'Intermediate/Lint'),
    mcpRecord: path.join(root, 'Saved/Mcp'),
    profiles: path.join(root, 'Saved/Profiling/CSV'),
    project: path.join(root, 'Perihelion.uproject'),
    rememberedSeconds: path.join(path.dirname(engineLine), 'TestSeconds.json'),
    root,
    runFiles: path.join(root, 'Saved/Logs/Runs'),
    savedList: path.join(root, 'Saved/Generated.txt'),
    shaders: path.join(root, 'Shaders'),
    sources: path.join(root, 'Source'),
  };

  return layout;
});

/**
 * The layout of the stage's Unreal project in a folder, its
 * runs taking their turn on the home folder's engine line.
 */
const hostLayoutIn = Effect.fnUntraced(function* (folder: string) {
  const path = yield* Path.Path;
  const home = yield* Config.String('HOME');
  const { engineLine } = yield* HostPlatform;

  return yield* projectLayoutAt(path.resolve(folder), path.join(home, engineLine));
});

/**
 * The layout of a stand-in project in a folder, its runs taking their turn on a line
 * of its own below its `Saved`, so that no test waits for the host's engine runs.
 */
const standInLayoutAt = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;

  return yield* projectLayoutAt(root, path.join(root, 'Saved/EngineLine'));
});

/**
 * The stage's Unreal project, which the commands build and run: the one of the folder the command line
 * runs in ({@link StageProject.layerIn}), or a stand-in project ({@link StageProject.layerAt}).
 */
export class StageProject extends Context.Service<StageProject, ProjectLayout>()('@microeinhundert/perihelion-stage-cli/shared/api/stage-project/StageProject') {
  /**
   * The Unreal project in the given folder, for a test's stand-in project.
   */
  static readonly layerAt = (root: string) => {
    return Layer.effect(this, standInLayoutAt(root));
  };

  /**
   * The Unreal project the given folder holds, on the host's engine line.
   */
  static readonly layerIn = (folder: string) => {
    return Layer.effect(this, hostLayoutIn(folder));
  };
}

/**
 * Checks that the stage's Unreal project lies in its folder: fails with `StageProjectMissing`, naming
 * the way to run a command, where it does not, or the reason where the folder cannot be read.
 */
export const checkStageProject = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const { project, root } = yield* StageProject;

  const isThere = yield* fileSystem.exists(project).pipe(
    Effect.mapError((cause) => {
      return StageProjectMissing.make({
        message: `${root} could not be searched for Perihelion.uproject, the stage's Unreal project: ${cause.message}`,
      });
    }),
  );

  if (!isThere) {
    return yield* StageProjectMissing.make({
      message: `${root} holds no Perihelion.uproject, the stage's Unreal project: run the command through the npm scripts of the workspace that holds it, which run it in that folder.`,
    });
  }
});
