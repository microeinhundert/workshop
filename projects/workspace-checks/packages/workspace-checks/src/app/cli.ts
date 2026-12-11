import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { failClosedTeardown } from '@microeinhundert/effect-kit';
import { exitingTeardown, exitProcess, withFailureReport, withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { workspaceChecksCommand } from '#src/app/cli/workspace-checks-command.ts';

/**
 * The version `--version` prints: the package is still private and unversioned, though ADR 0031 decides it is published
 * from its project through the repository's release tool, which versions it.
 */
const VERSION = '0.0.0';

/**
 * The command line on Node's arguments, with Node's services. `Command.run` prints a failure that carries a
 * `CliError.userMessage` (what is wrong and its `Fix:` line); `withFailureReport` of kit-foundation writes every other
 * failure and defect to standard error, and `withLayerFailureReport` the cause of a layer that could not be built. The
 * process ends once it has answered, even where the configuration module keeps a timer running: with 0 when it passed,
 * 1 when the repository does not match its baseline (the code `ChecksFailed` names) and 2 for everything else, a usage
 * error, a configuration failure, a file it cannot read, a failing git call or a defect (`failClosedTeardown`), so a
 * broken setup never reads as Violations.
 */
Command.run(workspaceChecksCommand, {
  version: VERSION,
}).pipe(
  withFailureReport,
  Effect.provide(NodeServices.layer.pipe(withLayerFailureReport)),
  NodeRuntime.runMain({
    disableErrorReporting: true,
    teardown: exitingTeardown(failClosedTeardown, exitProcess),
  }),
);
