import { Effect, Option, Path } from 'effect';

import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import type { ProjectPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { sessionFolder } from '#src/features/project/api/repository-root.ts';
import { KIT_PACKAGE } from '#src/features/settings/model/hook-settings.ts';
import { isRestoreCommand, KIT_NAME, type RestoreCall, rootedInstall } from '#src/features/settings/model/missing-bin.ts';

/**
 * The commands that repair the kit in a project, as the broken configuration's Policy names and judges them: the bare
 * install of its package manager, the install that names the project root and works from any folder, the build of the
 * kit, and whether a Bash command run in a folder is one of them.
 */
export interface RepairCommands {
  readonly build: string;
  readonly install: string;
  readonly repair: string;
  readonly repairs: (command: string, cwd: string) => boolean;
}

/**
 * The commands that repair the kit with the given package manager in the given project root, a path a command names
 * resolved against its folder by `resolve`.
 */
const repairCommandsOf = (manager: ProjectPackageManager, root: string, resolve: RestoreCall['resolve']): RepairCommands => {
  const commands = {
    folder: KIT_PACKAGE,
    install: manager.install,
    manager: manager.name,
    root,
    rootOption: manager.rootOption,
  };

  return {
    build: `${manager.name} run build -w ${KIT_NAME}`,
    install: manager.install,
    repair: rootedInstall(commands),
    repairs: (command, cwd) => {
      return isRestoreCommand(
        {
          command,
          cwd,
          resolve,
        },
        commands,
      );
    },
  };
};

/**
 * The commands that repair the kit in the project a call runs in: the project root is the folder the session works in
 * (`CLAUDE_PROJECT_DIR`, else the call's folder), the package manager is that root's, the install names the root with
 * the manager's option for it (`npm ci --prefix /work/app`), and the kit is in its default folder (`KIT_PACKAGE`,
 * since a configuration that does not load names no `hookBin`); a command is judged as the hook of a bin that is not
 * built judges it (`isRestoreCommand`), so a bare install passes only from the root. None when the package manager
 * cannot be told. The broken configuration's Policy loads this module on demand, so a hook call under a configuration
 * that loads never reads the package manager for it.
 */
export const repairCommandsAt = Effect.fnUntraced(function* (cwd: string) {
  const path = yield* Path.Path;
  const root = yield* sessionFolder(Option.some(cwd));

  return yield* projectPackageManager(root).pipe(
    Effect.map((manager) => {
      return repairCommandsOf(manager, root, path.resolve);
    }),
    Effect.option,
  );
});
