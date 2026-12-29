import { Function, Option, pipe, Result, String } from 'effect';

import type { PackageManagerFailure } from '#src/features/package-manager/model/package-manager-failures.ts';
import type { ProjectPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { ToolProgramMissing } from '#src/features/project-tool/model/project-tool-failures.ts';
import { INSTALL_PLACEHOLDER, type ProjectTool } from '#src/features/project-tool/model/project-tool.ts';
import { fillPlaceholder } from '#src/shared/model/placeholder.ts';
import { isProgramPath } from '#src/shared/model/program-path.ts';

/**
 * The project's package manager, or why the kit could not name it.
 */
type DetectedManager = Result.Result<ProjectPackageManager, PackageManagerFailure>;

/**
 * The install command a hint names: the project's package manager's, or, where
 * the kit could not name the manager, the project's own with the reason.
 */
const installCommand = (manager: DetectedManager) => {
  return Result.match(manager, {
    onFailure: (failure) => {
      return `the project's install command (${failure.message})`;
    },
    onSuccess: ({ install }) => {
      return `\`${install}\``;
    },
  });
};

/**
 * The failure of a tool whose program is not installed: where it was looked for, the prefix's file the folder lacks,
 * and its hint, with `{install}` replaced by the project's install command.
 */
export const missingProgram = (tool: ProjectTool, program: string, context: { readonly manager: DetectedManager; readonly prefixed: boolean }) => {
  const { manager, prefixed } = context;
  const where = isProgramPath(program) ? `${program} is missing` : `${program} is not on PATH`;

  const lockfile = Option.match(Option.filter(tool.wrapIf, Function.constant(!prefixed)), {
    onNone: Function.constant(''),
    onSome: ({ file }) => {
      return ` and the folder has no ${file}`;
    },
  });

  return ToolProgramMissing.make({
    hint: Option.map(tool.missingHint, fillPlaceholder(INSTALL_PLACEHOLDER, installCommand(manager))),
    message: String.concat(where, lockfile),
    program,
  });
};

/**
 * What a Policy says of a tool whose program is not installed: where it was looked
 * for, what was not done for it (`the edited file was not formatted`), and its hint.
 */
export const missingProgramText = (missing: ToolProgramMissing, undone: string) => {
  const hint = pipe(
    missing.hint,
    Option.map((text) => {
      return `; ${text}`;
    }),
    Option.getOrElse(Function.constant('')),
  );

  return `${missing.message}, so ${undone}${hint}.`;
};
