import { Array, Effect, Option, Path, Result } from 'effect';

import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import { modulePaths, type ProjectPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { missingProgram } from '#src/features/project-tool/model/missing-program.ts';
import { type FillWord, type ProjectTool, toolCommand, type ToolCommand } from '#src/features/project-tool/model/project-tool.ts';
import { folderHolds } from '#src/shared/api/folder-files.ts';
import { findProgram } from '#src/shared/api/program-lookup.ts';

/**
 * Whether a tool runs in a folder: the folder holds one of its `whenFile`s, if it names any.
 */
export const runsIn = Effect.fnUntraced(function* (folder: string, tool: ProjectTool) {
  if (Array.isReadonlyArrayEmpty(tool.whenFiles)) {
    return true;
  }

  const held = yield* Effect.findFirst(tool.whenFiles, (file) => {
    return folderHolds(folder, file);
  });

  return Option.isSome(held);
});

/**
 * Whether a tool's command runs behind its prefix: the folder holds the prefix's file.
 */
const isPrefixed = (tool: ProjectTool, folder: string) => {
  return Option.match(tool.wrapIf, {
    onNone: () => {
      return Effect.succeed(false);
    },
    onSome: ({ file }) => {
      return folderHolds(folder, file);
    },
  });
};

/**
 * Where a program written as a path (`node_modules/.bin/prettier`) may be, relative to the folder: one below
 * `node_modules/` in each module folder of the project's package manager (`modulePaths`), when it is known.
 */
const programPlaces = Effect.fnUntraced(function* (folder: string, program: string, manager: Option.Option<ProjectPackageManager>) {
  const path = yield* Path.Path;

  const relative = Option.match(manager, {
    onNone: () => {
      return [program];
    },
    onSome: (known) => {
      return modulePaths(known, program);
    },
  });

  return Array.map(relative, (file) => {
    return path.resolve(folder, file);
  });
});

/**
 * A tool's command as it runs in a folder.
 */
interface ReadyCommand {
  /**
   * The command, its program where it is installed.
   */
  readonly command: ToolCommand;
  /**
   * The program as the tool or its prefix writes it, for a message.
   */
  readonly program: string;
}

/**
 * A tool's command ready to run in the given folder: its placeholders filled, behind its prefix where the folder holds
 * the prefix's file, its program found on `PATH` or, for one written as a path, relative to the folder under the
 * project's package manager. Fails with `ToolProgramMissing` when the program is not installed.
 */
export const readyCommand = Effect.fnUntraced(function* (tool: ProjectTool, folder: string, fill: FillWord) {
  const prefixed = yield* isPrefixed(tool, folder);
  const [program, ...args] = toolCommand(tool, fill, prefixed);
  const manager = yield* Effect.result(projectPackageManager(folder));
  const places = yield* programPlaces(folder, program, Result.getSuccess(manager));
  const found = yield* findProgram(program, places);

  if (Option.isNone(found)) {
    return yield* missingProgram(tool, program, {
      manager,
      prefixed,
    });
  }

  const ready: ReadyCommand = {
    command: [found.value, ...args],
    program,
  };

  return ready;
});
