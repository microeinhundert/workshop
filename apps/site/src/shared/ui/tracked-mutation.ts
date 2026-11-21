import { Effect, type Option, Predicate } from 'effect';
import { Atom, type AtomRegistry } from 'effect/reactivity';

import { causeFailureMessage, type StreamFailure } from '#src/shared/model/call-failure.ts';
import { BUSY, failedFor, IDLE, isBusy, type MutationProgress, withoutFailure } from '#src/shared/model/mutation-progress.ts';
import { mutate } from '#src/shared/ui/atom-mutation.ts';
import { type ComponentHandle, useState } from '#src/shared/ui/component-atoms.ts';
import type { ComponentProgram } from '#src/shared/ui/component-programs.ts';

/**
 * A component's tracked mutation, as {@link useTrackedMutation} returns it.
 */
export interface TrackedMutation {
  readonly clearFailure: ComponentProgram;
  readonly read: () => MutationProgress;
  readonly reject: (reason: string) => ComponentProgram;
  readonly run: <Input, Success, Failure extends StreamFailure>(mutation: Atom.AtomResultFn<Input, Success, Failure>, input: Input, succeeded: (success: Success) => ComponentProgram) => ComponentProgram;
  readonly unlessBusy: (program: ComponentProgram) => Effect.Effect<Option.Option<void>, never, AtomRegistry.AtomRegistry>;
}

/**
 * Gives a component one tracked mutation: `run` performs a Studio RPC mutation and continues with its success,
 * `read` returns its progress (idle, busy or failed with a reason), `reject` records a failure for an attempt that was refused before it
 * was sent, `clearFailure` forgets the last failure, and `unlessBusy` guards a program so it does nothing while a
 * mutation is in flight.
 */
export const useTrackedMutation = <Props>(handle: ComponentHandle<Props>): TrackedMutation => {
  const progress = useState(handle, IDLE);

  /**
   * Runs the mutation with its input: the component is busy until it settles, then shows why it failed, also when it
   * was interrupted or hit a defect, or runs the continuation with its success.
   */
  const run = <Input, Success, Failure extends StreamFailure>(mutation: Atom.AtomResultFn<Input, Success, Failure>, input: Input, succeeded: (success: Success) => ComponentProgram): ComponentProgram => {
    return Effect.andThen(
      Atom.set(progress.atom, BUSY),
      mutate(mutation, input).pipe(
        Effect.matchCauseEffect({
          onFailure: (cause) => {
            return Atom.set(progress.atom, cause.pipe(causeFailureMessage, failedFor));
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
    return Atom.set(progress.atom, failedFor(reason));
  };

  /**
   * Forgets the failure of the last attempt, such as when the form that showed it is closed; a mutation in flight
   * stays busy.
   */
  const clearFailure = Atom.update(progress.atom, withoutFailure);

  /**
   * Runs the program only while no mutation is in flight.
   */
  const unlessBusy = (program: ComponentProgram) => {
    return Effect.when(program, Effect.map(Atom.get(progress.atom), Predicate.not(isBusy)));
  };

  return { clearFailure, read: progress.read, reject, run, unlessBusy };
};
