import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { prepareSitesCheckoutCommand } from '#src/commands/prepare-sites-checkout-command.ts';

/**
 * Version the command line reports; the package is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * Prepares the checkout named on the command line, on Node's file system and processes.
 */
NodeRuntime.runMain(
  Effect.provide(
    Command.run(prepareSitesCheckoutCommand, {
      version: VERSION,
    }),
    NodeServices.layer,
  ),
);
