import { Effect } from 'effect';
import { AtomRegistry } from 'effect/reactivity';
import { type Handle, on } from 'remix/component';

import { pageRegistry } from '#src/binding/page-registry.ts';

/**
 * A program a component runs in response to an event: it reads and writes the page's atoms and handles its own
 * failures.
 */
export type ComponentProgram = Effect.Effect<void, never, AtomRegistry.AtomRegistry>;

/**
 * The event names Remix's `on` accepts for a host element.
 */
type EventName<Target extends Element> = Parameters<typeof on<Target>>[0];

/**
 * The event Remix's `on` hands its listener for a host element and event name.
 */
type HostEvent<Target extends Element, Name extends EventName<Target>> = Parameters<Parameters<typeof on<Target, Name>>[1]>[0];

/**
 * The part of a component's handle that programs use: the signal that interrupts them when the component is removed.
 */
type ProgramHandle = Pick<Handle<unknown>, 'signal'>;

/**
 * Runs a component program on the page registry, interrupted when the component is removed.
 */
const runFor = (handle: ProgramHandle, program: ComponentProgram) => {
  Effect.runFork(program.pipe(Effect.provideService(AtomRegistry.AtomRegistry, pageRegistry)), {
    signal: handle.signal,
  });
};

/**
 * Mixin that runs a program on every event of the given name on its host element; the program runs on the page
 * registry and is interrupted with the component.
 */
export const onEvent = <Target extends Element = HTMLElement, Name extends EventName<Target> = EventName<Target>>(handle: ProgramHandle, name: Name, program: (event: HostEvent<Target, Name>) => ComponentProgram) => {
  return on<Target, Name>(name, (event) => {
    runFor(handle, program(event));
  });
};

/**
 * Cancels the browser's default handling of an event, such as Escape closing a dialog on its own. Event programs
 * start synchronously, so the cancellation takes effect before the browser acts.
 */
export const preventDefault = (event: Event) => {
  return Effect.sync(() => {
    event.preventDefault();
  });
};

/**
 * Mixin that submits its form through a program instead of the browser: the navigation is cancelled, the form is
 * cleared so entered secrets do not linger in the page, and the program receives the data that was entered.
 */
export const onSubmit = (handle: ProgramHandle, program: (data: FormData) => ComponentProgram) => {
  return on<HTMLFormElement, 'submit'>('submit', (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    event.currentTarget.reset();
    runFor(handle, program(data));
  });
};
