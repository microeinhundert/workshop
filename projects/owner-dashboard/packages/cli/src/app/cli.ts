#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { failClosedTeardown } from '@microeinhundert/effect-kit';
import { Effect, Layer, References } from 'effect';
import { Command } from 'effect/cli';
import { Digest } from 'effect/crypto';

import { dashboardCommand } from '#src/app/cli/dashboard-command.ts';

/**
 * `dashboard <command>`, on Node's own type stripping with no build step. Its standard output
 * is read by programs, so logs go to standard error, and it exits with 2 where it cannot do what it was asked for.
 */
Command.run(dashboardCommand, {
  version: '0.0.0',
}).pipe(
  Effect.provide([NodeServices.layer, Digest.layerWebCrypto, Layer.succeed(References.LogToStderr, true)]),
  NodeRuntime.runMain({
    teardown: failClosedTeardown,
  }),
);
