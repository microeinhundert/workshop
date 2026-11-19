import { Effect } from 'effect';
import { Atom, AtomRegistry } from 'effect/reactivity';
import { type Handle, navigate } from 'remix/component';

import { pageRegistry } from '@/shared/ui/page-registry';

/**
 * A program a component runs in response to an event: it reads and writes the page's atoms and handles its own
 * failures.
 */
export type ComponentProgram = Effect.Effect<void, never, AtomRegistry.AtomRegistry>;

/**
 * A form submission as a handler receives it: the event, whose target is the submitted form.
 */
type FormSubmitEvent = SubmitEvent & { readonly currentTarget: HTMLFormElement };

/**
 * Runs a component program on the page registry, interrupted when the component is removed.
 */
const runOn = (handle: Pick<Handle<unknown>, 'signal'>, program: ComponentProgram) => {
  Effect.runFork(program.pipe(Effect.provideService(AtomRegistry.AtomRegistry, pageRegistry)), { signal: handle.signal });
};

/**
 * Turns a program into an event handler of the component.
 */
export const handler = <Props, Event>(handle: Handle<Props>, program: (event: Event) => ComponentProgram) => {
  return (event: Event) => {
    runOn(handle, program(event));
  };
};

/**
 * Turns a program into a handler of an event whose details it does not need, such as a button click.
 */
export const action = <Props>(handle: Handle<Props>, program: () => ComponentProgram) => {
  return () => {
    runOn(handle, program());
  };
};

/**
 * Turns a program into the submit handler of a form that the component submits itself: the browser's navigation is
 * cancelled, the form is cleared so entered secrets do not linger in the page, and the program receives the data
 * that was entered.
 */
export const formHandler = <Props>(handle: Handle<Props>, program: (data: FormData) => ComponentProgram) => {
  return (event: FormSubmitEvent) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    event.currentTarget.reset();
    runOn(handle, program(data));
  };
};

/**
 * Runs a mutation atom with its input and succeeds with its result. The mutation stays mounted until it settles,
 * and its reactivity keys invalidate the queries that depend on it.
 */
export const mutate = <Input, Success, Failure>(mutation: Atom.AtomResultFn<Input, Success, Failure>, input: Input) => {
  return Effect.scoped(
    Effect.gen(function* () {
      yield* Atom.mount(mutation);
      yield* Atom.set(mutation, input);

      return yield* Atom.getResult(mutation, { suspendOnWaiting: true });
    }),
  );
};

/**
 * Clears a mutation's result, so a view that shows it starts over.
 */
export const resetMutation = <Input, Success, Failure>(mutation: Atom.AtomResultFn<Input, Success, Failure>) => {
  return Atom.set(mutation, Atom.Reset);
};

/**
 * Navigates the page to another Studio location through the Remix runtime.
 */
export const navigateTo = (href: string) => {
  return Effect.promise(() => {
    return navigate(href);
  });
};
