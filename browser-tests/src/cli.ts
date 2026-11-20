import { NodeHttpClient, NodeRuntime, NodeServices } from '@effect/platform-node';
import { Console, Effect, Layer } from 'effect';
import { Command } from 'effect/cli';

import { Claude } from '#src/claude/claude.ts';
import { planCommand } from '#src/commands/plan-command.ts';
import { reportCommand } from '#src/commands/report-command.ts';
import { runCommand } from '#src/commands/run-command.ts';
import { serveCommand } from '#src/commands/serve-command.ts';
import { pullRequestCommentsLayerNoDeps } from '#src/pull-request/pull-request-comments.ts';
import { PullRequests } from '#src/pull-request/pull-requests.ts';
import { VideoUploads } from '#src/report/video-uploads.ts';
import { toolFailureText } from '#src/tools/tool-failed.ts';

/**
 * Version the CLI reports; the package is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * The browser-testing CLI and its commands.
 */
const browserTests = Command.make('browser-tests').pipe(Command.withDescription('Browser tests of the Studio Site against a fake BFL'), Command.withSubcommands([serveCommand, runCommand, planCommand, reportCommand]));

/**
 * The platform the commands run on: Node's file system, processes, terminal and HTTP client.
 */
const platformLayer = Layer.mergeAll(NodeServices.layer, NodeHttpClient.layerUndici);

/**
 * The outside world the commands talk to, on the platform: Claude, GitHub's pull requests and their comments, and
 * the upload of recordings.
 */
const applicationLayer = Layer.mergeAll(Claude.layerNoDeps, PullRequests.layerNoDeps, pullRequestCommentsLayerNoDeps, VideoUploads.layerUnavailable).pipe(Layer.provideMerge(platformLayer));

/**
 * The CLI on its command-line arguments.
 */
const commandLine = Command.run(browserTests, { version: VERSION });

/**
 * The CLI, printing a tool failure to the error stream before the command fails with it.
 */
const main = Effect.tapErrorTag(commandLine, 'ToolFailed', (failure) => {
  return Console.error(toolFailureText(failure));
});

NodeRuntime.runMain(Effect.provide(main, applicationLayer));
