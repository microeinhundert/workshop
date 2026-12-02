import { Effect, type Predicate } from 'effect';

import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import { KIT_PACKAGE } from '#src/features/settings/model/hook-settings.ts';
import { isRestoreCommand, KIT_NAME } from '#src/features/settings/model/missing-bin.ts';

/**
 * The commands that repair the kit in a project, as the broken configuration's Policy names and judges them: the
 * install of its package manager, the build of the kit, and whether a Bash command is one of them.
 */
export interface RepairCommands {
  readonly build: string;
  readonly install: string;
  readonly repairs: Predicate.Predicate<string>;
}

/**
 * The commands that repair the kit in the project the given folder lies in: its package manager's install and the
 * kit's build, with the kit in its default folder (`KIT_PACKAGE`, since a configuration that does not load names no
 * `hookBin`), judged as the hook of a bin that is not built judges them (`isRestoreCommand`); none when the package
 * manager cannot be told. The broken configuration's Policy loads this module on demand, so a hook call under a
 * configuration that loads never reads the package manager for it.
 */
export const repairCommandsAt = (cwd: string) => {
  return projectPackageManager(cwd).pipe(
    Effect.map((manager): RepairCommands => {
      return {
        build: `${manager.name} run build -w ${KIT_NAME}`,
        install: manager.install,
        repairs: (command) => {
          return isRestoreCommand(command, {
            folder: KIT_PACKAGE,
            install: manager.install,
            manager: manager.name,
          });
        },
      };
    }),
    Effect.option,
  );
};
