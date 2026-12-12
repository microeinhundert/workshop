import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { AnswerRecord, failClosedTeardown, failWithoutAnswer } from '@microeinhundert/effect-kit';
import { exitingTeardown, exitProcess, withFailureReport, withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';

import manifest from '#package.json' with { type: 'json' };
import { workspaceChecksCommand } from '#src/app/cli/workspace-checks-command.ts';

/**
 * The command line on Node's arguments, with Node's services. `Command.run` prints a failure that carries a
 * `CliError.userMessage` (what is wrong and its `Fix:` line); `withFailureReport` of kit-foundation writes every other
 * failure and defect to standard error, and `withLayerFailureReport` the cause of a layer that could not be built. The
 * process ends once it has answered, even where the configuration module keeps a timer running: with 0 when it passed,
 * 1 when the repository does not match its baseline (the code `ChecksFailed` names) and 2 for everything else, a run
 * that answered nothing because a built-in flag (`--help`, `--version`, `--completions`, a declined `--wizard`)
 * skipped the command (`failWithoutAnswer`, each command's handler `answering`), a usage error, a configuration
 * failure, a file it cannot read, a failing git call or a defect (`failClosedTeardown`), so a broken setup never reads
 * as Violations.
 */
Command.run(workspaceChecksCommand, {
  // The version of the package, the one source of it, which `vp pack` writes into the bundle.
  version: manifest.version,
}).pipe(
  failWithoutAnswer,
  withFailureReport,
  Effect.provide(Layer.merge(NodeServices.layer, AnswerRecord.layer).pipe(withLayerFailureReport)),
  NodeRuntime.runMain({
    disableErrorReporting: true,
    teardown: exitingTeardown(failClosedTeardown, exitProcess),
  }),
);
