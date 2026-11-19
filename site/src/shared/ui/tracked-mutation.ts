import { Effect, Option } from 'effect';
import { Atom } from 'effect/reactivity';

import { callFailureMessage, type StreamFailure } from '@/shared/model/call-display';
import { type ComponentHandle, useState } from '@/shared/ui/component-atoms';
import { type ComponentProgram, mutate } from '@/shared/ui/component-programs';

/**
 * A component's mutation progress: whether a mutation is in flight and why the last attempt failed.
 */
export interface MutationProgress {
  readonly busy: boolean;
  readonly failure: Option.Option<string>;
}

/**
 * Progress before any attempt, and after one succeeded.
 */
const IDLE: MutationProgress = { busy: false, failure: Option.none() };

/**
 * Progress while a mutation is in flight; an earlier failure is cleared.
 */
const BUSY: MutationProgress = { busy: true, failure: Option.none() };

/**
 * Progress after an attempt failed for the given reason.
 */
const failed = (reason: string): MutationProgress => {
  return { busy: false, failure: Option.some(reason) };
};

/**
 * Gives a component one tracked mutation: `run` performs a Studio RPC mutation and continues with its success,
 * `read` returns whether one is in flight and the message of the last failure, `reject` records a failure for an
 * attempt that was refused before it was sent, `clearFailure` forgets the last failure, and `unlessBusy` guards a
 * program so it does nothing while a mutation is in flight.
 */
export const useTrackedMutation = <Props>(handle: ComponentHandle<Props>) => {
  const progress = useState(handle, IDLE);

  /**
   * Runs the mutation with its input: the component is busy until it settles, then shows why it failed or runs the
   * continuation with its success.
   */
  const run = <Input, Success, Failure extends StreamFailure>(mutation: Atom.AtomResultFn<Input, Success, Failure>, input: Input, succeeded: (success: Success) => ComponentProgram): ComponentProgram => {
    return Effect.andThen(
      Atom.set(progress.atom, BUSY),
      mutate(mutation, input).pipe(
        Effect.matchEffect({
          onFailure: (failure) => {
            return Atom.set(progress.atom, failure.pipe(callFailureMessage, failed));
          },
          onSuccess: (success) => {
            return Effect.andThen(Atom.set(progress.atom, IDLE), succeeded(success));
          },
        }),
      ),
    );
  };

  /**
   * Records a failed attempt that was refused on the page, such as an invalid form, without sending anything.
   */
  const reject = (reason: string) => {
    return Atom.set(progress.atom, failed(reason));
  };

  /**
   * Forgets the failure of the last attempt, such as when the form that showed it is closed; a mutation in flight
   * stays busy.
   */
  const clearFailure = Atom.update(progress.atom, (current) => {
    return { ...current, failure: Option.none() };
  });

  /**
   * Runs the program only while no mutation is in flight.
   */
  const unlessBusy = (program: ComponentProgram) => {
    return Effect.flatMap(Atom.get(progress.atom), (current) => {
      return Effect.when(program, Effect.succeed(!current.busy));
    });
  };

  return { clearFailure, read: progress.read, reject, run, unlessBusy };
};

/**
 * A component's tracked mutation, as {@link useTrackedMutation} returns it.
 */
export type TrackedMutation = ReturnType<typeof useTrackedMutation>;
