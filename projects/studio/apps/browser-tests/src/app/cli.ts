import { NodeHttpClient, NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';

import { bundleLeftoversCommand } from '#src/app/cli/bundle-leftovers-command.ts';
import { captureCommand } from '#src/app/cli/capture-command.ts';
import { e2eCommand } from '#src/app/cli/e2e-command.ts';
import { planCommand } from '#src/app/cli/plan-command.ts';
import { reportCommand } from '#src/app/cli/report-command.ts';
import { runCommand } from '#src/app/cli/run-command.ts';
import { serveCommand } from '#src/app/cli/serve-command.ts';
import { verifyCommand } from '#src/app/cli/verify-command.ts';
import { Claude } from '#src/features/claude/api/claude.ts';
import { PullRequestComments } from '#src/features/pull-request/api/pull-request-comments.ts';
import { PullRequests } from '#src/features/pull-request/api/pull-requests.ts';
import { VideoUploads } from '#src/features/report/api/video-uploads.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';

/**
 * Version the CLI reports; the package is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * The browser-testing CLI and its commands.
 */
const browserTests = Command.make('browser-tests').pipe(
  Command.withDescription('Browser tests of the Studio Site against a fake BFL'),
  Command.withSubcommands([serveCommand, runCommand, planCommand, reportCommand, captureCommand, verifyCommand, e2eCommand, bundleLeftoversCommand]),
);

/**
 * The platform the commands run on: Node's file system, processes, terminal and HTTP client.
 */
const platformLayer = Layer.mergeAll(NodeServices.layer, NodeHttpClient.layerUndici);

/**
 * The outside world the commands talk to, on the platform: Claude, GitHub's pull requests and their comments, the
 * Sites and browsers specs run on, and the upload of recordings.
 */
const applicationLayer = Layer.mergeAll(Claude.layerNoDeps, PullRequests.layerNoDeps, PullRequestComments.layerNoDeps, SiteSpecs.layerNoDeps, VideoUploads.layerNoDeps).pipe(Layer.provideMerge(platformLayer));

/**
 * The CLI on its command-line arguments.
 */
Command.run(browserTests, {
  version: VERSION,
}).pipe(Effect.provide(applicationLayer), NodeRuntime.runMain());
