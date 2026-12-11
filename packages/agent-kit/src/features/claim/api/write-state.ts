import { Effect, Option, Result } from 'effect';

import { previousStateOf, readHeldTask, saveState } from '#src/features/claim/api/task-state.ts';
import type { State } from '#src/features/claim/model/claim-records.ts';
import type { IssueRef } from '#src/shared/model/github-issue-records.ts';

/**
 * The fields of the state a run sets; a field it leaves out keeps its previous value.
 */
export type StatePatch = Pick<State, 'branch' | 'brief' | 'lastStep' | 'nextStep' | 'pullRequest'>;

/**
 * What a run writes into the state of a task: the fields it sets, and who and when.
 */
interface StateUpdate {
  readonly now: State['updatedAt'];
  readonly patch: StatePatch;
  readonly run: string;
}

/**
 * The state of a task with the patch's fields set: the previous state (an empty one where there is none) under them,
 * written by the run now.
 */
export const patchedState = (previous: Option.Option<State>, update: StateUpdate): State => {
  return {
    ...Option.getOrElse(previous, () => {
      return {
        failures: [],
        parked: false,
      };
    }),
    ...update.patch,
    updatedAt: update.now,
    updatedBy: update.run,
  };
};

/**
 * Writes the state of an issue for the run that holds it: fails with the reason where the run may not write (it does
 * not hold the task, or holds it for less than the margin), otherwise saves the state in the issue's one state comment
 * and succeeds with it.
 */
export const writeState = Effect.fn('writeState')(function* (ref: IssueRef, run: string, patch: StatePatch) {
  const held = yield* readHeldTask(ref, run);

  return yield* Result.match(held, {
    onFailure: (reason) => {
      return Effect.succeed(Result.fail(reason));
    },
    onSuccess: Effect.fnUntraced(function* ({ listing, now }) {
      const state = patchedState(previousStateOf(listing), {
        now,
        patch,
        run,
      });

      yield* saveState(ref, listing, state);

      return Result.succeed(state);
    }),
  });
});
