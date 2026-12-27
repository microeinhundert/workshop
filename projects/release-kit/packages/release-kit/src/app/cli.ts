import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { exitingTeardown, exitProcess, withFailureReport, withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Effect, Layer, Runtime } from 'effect';
import { Command } from 'effect/cli';
import { FetchHttpClient } from 'effect/http';

import manifest from '#package.json' with { type: 'json' };
import { withFailureAnnotation } from '#src/app/cli/failure-annotation.ts';
import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { UPLOAD_CLIENT } from '#src/app/github-upload-client-layer.ts';
import { Archiver } from '#src/shared/api/archiver.ts';
import { BuildScripts } from '#src/shared/api/build-scripts.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { Git } from '#src/shared/api/git.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { Npm } from '#src/shared/api/npm.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { Site } from '#src/shared/api/site.ts';

/**
 * The command line on Node's arguments, with GitHub Actions' runner and the live platform services (GitHub's REST API
 * and the npm registry over `fetch`, a release's files uploaded over Node's own HTTP client, git, npm, a Pages site's
 * build, `tar` and the scripts that build release files over their command lines). `Command.run` prints a failure that
 * carries a `CliError.userMessage` (what is wrong and its `Fix:` line), which `withFailureAnnotation` also annotates on
 * the workflow run; `withFailureReport` of kit-foundation writes every other failure and defect to standard error, and
 * `withLayerFailureReport` the cause of a layer that could not be built. The process ends with 0 or 1 once it has
 * answered, even where the configuration module keeps a timer running.
 */
Command.run(releaseKitCommand, {
  // The version of the package, the one source of it, which `vp pack` writes into the bundle.
  version: manifest.version,
}).pipe(
  withFailureAnnotation,
  withFailureReport,
  Effect.provide(
    Layer.mergeAll(Runner.layerNoDeps, Changesets.layerNoDeps, GitHub.layerNoDeps, Npm.layerNoDeps, Git.layerNoDeps, Site.layerNoDeps, Archiver.layerNoDeps, BuildScripts.layerNoDeps).pipe(
      Layer.provideMerge(Layer.mergeAll(NodeServices.layer, FetchHttpClient.layer, UPLOAD_CLIENT)),
      withLayerFailureReport,
    ),
  ),
  NodeRuntime.runMain({
    disableErrorReporting: true,
    teardown: exitingTeardown(Runtime.defaultTeardown, exitProcess),
  }),
);
