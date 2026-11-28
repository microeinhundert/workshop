import { NodeHttpClient, NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';

import { Claude } from '#src/claude/claude.ts';
import { captureCommand } from '#src/commands/capture-command.ts';
import { e2eCommand } from '#src/commands/e2e-command.ts';
import { planCommand } from '#src/commands/plan-command.ts';
import { reportCommand } from '#src/commands/report-command.ts';
import { runCommand } from '#src/commands/run-command.ts';
import { serveCommand } from '#src/commands/serve-command.ts';
import { verifyCommand } from '#src/commands/verify-command.ts';
import { PullRequestComments } from '#src/pull-request/pull-request-comments.ts';
import { PullRequests } from '#src/pull-request/pull-requests.ts';
import { VideoUploads } from '#src/report/video-uploads.ts';
import { SiteSpecs } from '#src/run/site-specs.ts';

/**
 * Version the CLI reports; the package is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * The browser-testing CLI and its commands.
 */
const browserTests = Command.make('browser-tests').pipe(Command.withDescription('Browser tests of the Studio Site against a fake BFL'), Command.withSubcommands([serveCommand, runCommand, planCommand, reportCommand, captureCommand, verifyCommand, e2eCommand]));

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
const commandLine = Command.run(browserTests, {
  version: VERSION,
});

NodeRuntime.runMain(Effect.provide(commandLine, applicationLayer));
