import { Array, Effect } from 'effect';

import { failedRun, type NpmRun, succeeded } from '#src/shared/api/npm-cli.ts';
import { decodeStageList, npmAttempt, type NpmContext, unreadableOutput } from '#src/shared/api/npm-staging.ts';
import type { StagedVersion, StageId } from '#src/shared/model/npm-records.ts';

/**
 * The fix of a stage command npm refused on a maintainer's machine: these commands run as the maintainer, never in a
 * job.
 */
const MAINTAINER_FIX = 'Sign in to npm as a maintainer of the package (`npm login`), then run the command again.';

/**
 * The publishes of a package staged and awaiting approval (`npm stage list <name> --json`), each with its stage id.
 */
export const stagedPublishes = (context: NpmContext) => {
  return Effect.fn('Npm.stagedPublishes')(function* (name: string) {
    const doing = `listing the staged publishes of ${name}`;

    const listed = yield* npmAttempt(context, ['stage', 'list', name, '--json'], (run) => {
      if (succeeded(run)) {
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
 * Ends a stage command on a maintainer's machine: nothing for a success, the failure with the sign-in fix otherwise.
 */
const decided = (doing: string) => {
  return (run: NpmRun) => {
    if (succeeded(run)) {
      return Effect.void;
    }

    return Effect.fail(failedRun(doing, run, MAINTAINER_FIX));
  };
};

/**
 * Approves a staged publish (`npm stage approve <id>`), which publishes the version.
 */
export const approveStage = (context: NpmContext) => {
  return Effect.fn('Npm.approveStage')(function* (stageId: StageId) {
    yield* npmAttempt(context, ['stage', 'approve', stageId], decided(`approving staged publish ${stageId}`));
  });
};

/**
 * Rejects a staged publish (`npm stage reject <id>`), which deletes it and frees the version.
 */
export const rejectStage = (context: NpmContext) => {
  return Effect.fn('Npm.rejectStage')(function* (stageId: StageId) {
    yield* npmAttempt(context, ['stage', 'reject', stageId], decided(`rejecting staged publish ${stageId}`));
  });
};
