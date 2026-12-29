import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { failedCheckCommand } from '#src/app/cli/failed-check-command.ts';

/**
 * What `scripts/check-agent.sh` runs once a root check has failed. It runs on Node's own
 * type stripping, with no build step, since a check that failed may have built nothing.
 */
Command.run(failedCheckCommand, {
  version: '0.0.0',
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
