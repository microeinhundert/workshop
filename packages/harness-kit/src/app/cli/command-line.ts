import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { harnessKitCommand } from '#src/app/cli/harness-kit-command.ts';
import { TrackerSource } from '#src/features/tracker/lib/tracker-source.ts';

/**
 * Version the command line reports; the package is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * The command line on the arguments of Node's standard I/O, with the tracker `harness-kit tracker` uses. The bin loads
 * it on demand (`harness-kit-program.ts`), so `effect/cli` and the subcommands stay out of a hook call's import graph.
 */
export const runCommandLine = Command.run(harnessKitCommand, {
  version: VERSION,
}).pipe(Effect.provideServiceEffect(TrackerSource, TrackerSource.make));
