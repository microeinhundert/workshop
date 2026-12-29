#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect, Layer } from 'effect';
import { Command } from 'effect/cli';
import { Digest } from 'effect/crypto';

import { docsPicturesCommand } from '#src/app/cli/docs-pictures-command.ts';

/**
 * `docs-pictures <command>`, on Node's own type stripping with no build step.
 */
Command.run(docsPicturesCommand, {
  version: '0.0.0',
}).pipe(Effect.provide(Layer.merge(NodeServices.layer, Digest.layerWebCrypto)), NodeRuntime.runMain());
