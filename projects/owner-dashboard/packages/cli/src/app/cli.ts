#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';
import { Digest } from 'effect/crypto';

import { dashboardCommand } from '#src/app/cli/dashboard-command.ts';

/**
 * `dashboard <command>`, on Node's own type stripping with no build step.
 */
Command.run(dashboardCommand, {
  version: '0.0.0',
}).pipe(Effect.provide(Layer.merge(NodeServices.layer, Digest.layerWebCrypto)), NodeRuntime.runMain());
