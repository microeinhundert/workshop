#!/usr/bin/env node
import { NodeHttpClient, NodeRuntime, NodeServices } from '@effect/platform-node';
import { failClosedTeardown, failWithoutAnswer } from '@microeinhundert/effect-kit';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';

import { browserTestsCommand } from '#src/app/cli/browser-tests-command.ts';
import { commandServices } from '#src/app/cli/command-services.ts';

/**
 * The platform the commands run on: Node's files, processes and paths, and its HTTP client for the Anthropic API.
 */
const platformLayer = Layer.mergeAll(NodeServices.layer, NodeHttpClient.layerUndici);

/**
 * `browser-tests <command>`. `check` exits with 0 where the checks pass and with Playwright's code where they do not;
 * `plan`, `run` and `report` exit with 0 once their work is done, a failed case included. Every command exits with 2 on
 * a misused command line (`failClosedTeardown`) and where only `--help`, `--version` or `--completions` ran, so a help
 * text never reads as a pass. It runs on Node's own type stripping, with no build step.
 */
Command.run(browserTestsCommand, {
  version: '0.0.0',
}).pipe(
  failWithoutAnswer,
  Effect.provide(commandServices.pipe(Layer.provideMerge(platformLayer))),
  NodeRuntime.runMain({
    teardown: failClosedTeardown,
  }),
);
