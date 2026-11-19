import { Effect, Option, Result } from 'effect';
import { Atom } from 'effect/reactivity';

import type { DeletionTarget } from '@/features/generations/model/deletion-target';
import { callFailureMessage, GENERATION_KEYS, StudioClient } from '@/shared/rpc/studio-client';
import { type ComponentProgram, mutate } from '@/shared/ui/component-programs';

/**
 * The dialog's progress: whether a deletion is in flight and why the last one failed.
 */
export interface DeletionProgress {
  readonly busy: boolean;
  readonly error: string;
}

/**
 * A dialog that is neither deleting nor showing a failure.
 */
export const IDLE: DeletionProgress = { busy: false, error: '' };

/**
 * Deletes the target through the Studio RPCs, refreshing every query that shows generations.
 */
const deleteTarget = (target: DeletionTarget) => {
  const input = { payload: { draft_id: target.draft_id, request_id: target.request_id }, reactivityKeys: GENERATION_KEYS };

  if (target.kind === 'bulk') {
    return Effect.asVoid(mutate(StudioClient.mutation('DeleteGroup'), input));
  }

  return Effect.asVoid(mutate(StudioClient.mutation('DeleteGeneration'), input));
};

/**
 * Deletes the confirmed target and runs what follows its deletion, or keeps the dialog open with the reason it
 * failed.
 */
export const confirmDeletion = Effect.fnUntraced(function* (target: Option.Option<DeletionTarget>, progress: Atom.Writable<DeletionProgress>, deleted: (target: DeletionTarget) => ComponentProgram) {
  if (Option.isNone(target)) {
    return;
  }

  yield* Atom.set(progress, { busy: true, error: '' });
  const outcome = yield* Effect.result(deleteTarget(target.value));

  if (Result.isFailure(outcome)) {
    yield* Atom.set(progress, { busy: false, error: callFailureMessage(outcome.failure) });

    return;
  }

  yield* Atom.set(progress, IDLE);
  yield* deleted(target.value);
});

/**
 * Closes the dialog, unless a deletion is still in flight.
 */
export const closeUnlessBusy = Effect.fnUntraced(function* (progress: Atom.Writable<DeletionProgress>, close: ComponentProgram) {
  const current = yield* Atom.get(progress);

  if (!current.busy) {
    yield* close;
  }
});
