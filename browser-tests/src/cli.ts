import { NodeHttpClient, NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';

import { serveCommand } from '#src/commands/serve-command.ts';

/**
 * Version the CLI reports; the package is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * The browser-testing CLI and its commands.
 */
const browserTests = Command.make('browser-tests').pipe(Command.withDescription('Browser tests of the Studio Site against a fake BFL'), Command.withSubcommands([serveCommand]));

/**
 * The platform the commands run on: Node's file system, processes, terminal and HTTP client.
 */
const platformLayer = Layer.mergeAll(NodeServices.layer, NodeHttpClient.layerUndici);

NodeRuntime.runMain(browserTests.pipe(Command.run({ version: VERSION }), Effect.provide(platformLayer)));
