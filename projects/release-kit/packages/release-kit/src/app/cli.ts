import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';

import manifest from '#package.json' with { type: 'json' };
import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { Runner } from '#src/shared/api/runner.ts';

/**
 * The command line on Node's arguments, with GitHub Actions' runner. A subcommand writes its own failure with its fix
 * (`withFixReport`), so the runtime only ends the process with 1.
 */
Command.run(releaseKitCommand, {
  // The version of the package, the one source of it, which `vp pack` writes into the bundle.
  version: manifest.version,
}).pipe(
  Effect.provide(Layer.effect(Runner, Runner.make).pipe(Layer.provideMerge(NodeServices.layer))),
  NodeRuntime.runMain({
    disableErrorReporting: true,
  }),
);
