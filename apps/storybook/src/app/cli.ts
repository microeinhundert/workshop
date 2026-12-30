#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { houseStorybookCommand } from '#src/app/cli/house-storybook-command.ts';

/**
 * `house-storybook <command>`, on Node's own type stripping with no build step.
 */
Command.run(houseStorybookCommand, {
  version: '0.0.0',
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
