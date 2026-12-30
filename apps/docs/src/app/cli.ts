#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { docsCommand } from '#src/app/cli/docs-command.ts';

/**
 * `docs <command>`, on Node's own type stripping with no build step.
 */
Command.run(docsCommand, {
  version: '0.0.0',
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
