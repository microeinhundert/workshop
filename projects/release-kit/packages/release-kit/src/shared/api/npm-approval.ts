import { Array, Effect } from 'effect';

import { failedRun, hasSucceeded, runInTerminal } from '#src/shared/api/npm-cli.ts';
import { npmAttempt, type NpmContext, unreadableOutput } from '#src/shared/api/npm-context.ts';
import { decodeStageList } from '#src/shared/api/npm-staging.ts';
import { NpmCommandFailed } from '#src/shared/model/npm-failures.ts';
import type { StagedVersion, StageId } from '#src/shared/model/npm-records.ts';

/**
 * The fix of a stage command npm refused on a maintainer's
 * machine: these commands run as the maintainer, never in a job.
 */
const MAINTAINER_FIX = 'Sign in to npm as a maintainer of the package (`npm login`), then run the command again.';

/**
 * The publishes of a package staged and awaiting approval (`npm stage list <name> --json`), each with its stage id.
 */
export const stagedPublishes = (context: NpmContext) => {
  return Effect.fn('Npm.stagedPublishes')(function* (name: string) {
    const doing = `listing the staged publishes of ${name}`;

    const listed = yield* npmAttempt(context, ['stage', 'list', name, '--json'], (run) => {
      if (hasSucceeded(run)) {
        return Effect.mapError(decodeStageList(run.stdout), unreadableOutput(doing));
      }

      return Effect.fail(failedRun(doing, run, MAINTAINER_FIX));
    });

    return Array.map(listed, (item): StagedVersion => {
      return {
        stageId: item.id,
        version: item.version,
      };
    });
  });
};

/**
 * Runs a stage command on a maintainer's machine in their terminal, where npm asks
 * for their 2FA and writes what went wrong: nothing for a success, the failure with
 * the sign-in fix otherwise. It is not retried, since it asks the person again.
 */
const inTerminal = Effect.fnUntraced(function* (context: NpmContext, args: readonly [string, ...string[]], doing: string) {
  yield* context.floor;

  const run = yield* runInTerminal(context.spawner, ['npm', ...args]);

  if (!hasSucceeded(run)) {
    return yield* NpmCommandFailed.make({
      fix: MAINTAINER_FIX,
      message: `npm failed ${doing}, exiting with ${run.exitCode}; npm wrote why above.`,
    });
  }
});

/**
 * Approves a staged publish (`npm stage approve <id>`), which publishes the version, in the maintainer's terminal.
 */
export const approveStage = (context: NpmContext) => {
  return Effect.fn('Npm.approveStage')(function* (stageId: StageId) {
    yield* inTerminal(context, ['stage', 'approve', stageId], `approving staged publish ${stageId}`);
  });
};

/**
 * Rejects a staged publish (`npm stage reject <id>`), which
 * deletes it and frees the version, in the maintainer's terminal.
 */
export const rejectStage = (context: NpmContext) => {
  return Effect.fn('Npm.rejectStage')(function* (stageId: StageId) {
    yield* inTerminal(context, ['stage', 'reject', stageId], `rejecting staged publish ${stageId}`);
  });
};
