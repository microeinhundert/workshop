import { type Cause, Effect, type Option, Predicate } from 'effect';
import { Atom, type AtomRegistry } from 'effect/reactivity';

import { mutate } from '#src/binding/atom-mutation.ts';
import { type ComponentHandle, useState } from '#src/binding/component-atoms.ts';
import type { ComponentProgram } from '#src/binding/component-programs.ts';
import { BUSY, failedFor, IDLE, isBusy, type MutationProgress, withoutFailure } from '#src/binding/mutation-progress.ts';

/**
 * A component's tracked mutation, as {@link useTrackedMutation} returns it, for mutations that fail with `Failure`.
 */
export interface TrackedMutation<Failure> {
  readonly clearFailure: ComponentProgram;
  readonly read: () => MutationProgress;
  readonly reject: (reason: string) => ComponentProgram;
  readonly run: <Input, Success, RunFailure extends Failure>(mutation: Atom.AtomResultFn<Input, Success, RunFailure>, input: Input, succeeded: (success: Success) => ComponentProgram) => ComponentProgram;
  readonly unlessBusy: (program: ComponentProgram) => Effect.Effect<Option.Option<void>, never, AtomRegistry.AtomRegistry>;
}

/**
 * Creates the `run` of a tracked mutation over its progress atom: the component is busy until the mutation settles,
 * then shows why it failed, also when it was interrupted or hit a defect, or runs the continuation with its success.
 */
const mutationRunner = <Failure>(progress: Atom.Writable<MutationProgress>, describeFailure: (cause: Cause.Cause<Failure>) => string): TrackedMutation<Failure>['run'] => {
  return (mutation, input, succeeded) => {
    return Effect.andThen(
      Atom.set(progress, BUSY),
      mutate(mutation, input).pipe(
        Effect.matchCauseEffect({
          onFailure: (cause) => {
            return Atom.set(progress, failedFor(describeFailure(cause)));
          },
          onSuccess: (success) => {
            return Effect.andThen(Atom.set(progress, IDLE), succeeded(success));
          },
        }),
      ),
    );
  };
};

/**
 * Gives a component one tracked mutation: `run` performs a mutation and continues with its success, `read` returns
 * its progress (idle, busy or failed with a reason), `reject` records a failure for an attempt that was refused before
 * it was sent, `clearFailure` forgets the last failure, and `unlessBusy` guards a program so it does nothing while a
 * mutation is in flight. `describeFailure` turns the cause a mutation ended with, its failure, a defect or an
 * interruption, into the reason the component shows.
 */
export const useTrackedMutation = <Props, Failure>(handle: ComponentHandle<Props>, describeFailure: (cause: Cause.Cause<Failure>) => string): TrackedMutation<Failure> => {
  const progress = useState(handle, IDLE);

  /**
   * Runs the mutation with its input and tracks its progress.
   */
  const run = mutationRunner(progress.atom, describeFailure);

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

  return {
    clearFailure,
    read: progress.read,
    reject,
    run,
    unlessBusy,
  };
};
