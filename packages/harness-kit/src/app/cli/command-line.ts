import { NodeTerminal } from '@effect/platform-node';
import { Effect, Terminal } from 'effect';
import { CliOutput, Command } from 'effect/cli';

import manifest from '#package.json' with { type: 'json' };
import { harnessKitCommand } from '#src/app/cli/harness-kit-command.ts';
import { TrackerSource } from '#src/features/tracker/lib/tracker-source.ts';
import { cliFormatter } from '#src/shared/lib/cli-formatter.ts';

/**
 * The command line on the arguments of Node's standard I/O, printing with the kit's formatter (`cliFormatter`), with
 * the tracker `harness-kit tracker` uses and Node's
 * terminal, which only the command line asks for (the bin's platform, `bin-platform.ts`, leaves it out). The bin loads
 * it on demand (`harness-kit-program.ts`), so `effect/cli`, the subcommands and the terminal's `node:readline` stay out
 * of a hook call's import graph.
 */
export const runCommandLine = Command.run(harnessKitCommand, {
  // The version of the package, the one source of it (ADR 0013), which `vp pack` writes into the bundle.
  version: manifest.version,
}).pipe(Effect.provideServiceEffect(CliOutput.Formatter, cliFormatter), Effect.provideServiceEffect(TrackerSource, TrackerSource.make), Effect.provideServiceEffect(Terminal.Terminal, NodeTerminal.make()), Effect.scoped);
