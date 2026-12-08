import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, Layer, Runtime } from 'effect';
import { Command } from 'effect/cli';

import manifest from '#package.json' with { type: 'json' };
import { withFailureReport } from '#src/app/cli/failure-report.ts';
import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { exitingTeardown } from '#src/app/process-exit.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { Runner } from '#src/shared/api/runner.ts';

/**
 * The command line on Node's arguments, with GitHub Actions' runner. `Command.run` prints a failure that carries a
 * `CliError.userMessage` (what is wrong and its `Fix:` line); `withFailureReport` writes every other failure and defect
 * to standard error. The process ends with 0 or 1 once it has answered, even where the configuration module keeps a
 * timer running.
 */
Command.run(releaseKitCommand, {
  // The version of the package, the one source of it, which `vp pack` writes into the bundle.
  version: manifest.version,
}).pipe(
  withFailureReport,
  Effect.provide(Layer.mergeAll(Runner.layer, Changesets.layerNoDeps).pipe(Layer.provideMerge(NodeServices.layer))),
  NodeRuntime.runMain({
    disableErrorReporting: true,
    teardown: exitingTeardown(Runtime.defaultTeardown),
  }),
);
