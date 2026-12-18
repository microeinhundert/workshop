import { Console, Effect } from 'effect';
import { Command } from 'effect/cli';

import { configFlag } from '#src/app/cli/config-flag.ts';
import { projectStatus } from '#src/features/status/lib/project-status.ts';

/**
 * `status`: run on a maintainer's machine with `GITHUB_TOKEN` set to a read-only token and `GITHUB_REPOSITORY` naming
 * the repository, it prints each lane's intended and current release, what awaits approval, how each lane is approved
 * and a warning for each GitHub setting that drifted from what `setup` makes; it writes nothing.
 */
export const statusCommand = Command.make(
  'status',
  {
    config: configFlag,
  },
  (flags) => {
    return Effect.flatMap(projectStatus(flags.config), (status) => {
      return Console.log(status);
    });
  },
).pipe(Command.withDescription("Show each lane's intended and current release, what awaits approval, and GitHub settings that drifted"));
