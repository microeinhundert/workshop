import { Cause, Effect, pipe, Predicate, String } from 'effect';

import { isInTestBrowser } from '#src/shared/lib/test-browser.ts';

/**
 * Writes the name of a stage into what it failed with, in the message and in the stack, which some reports print alone.
 */
const failedIn = (label: string, failure: Error): Error => {
  const message = `In the step "${label}": ${failure.message}`;

  // The message of what a browser throws itself, a `DOMException`, can only be read.
  if (Predicate.isUndefined(Object.getOwnPropertyDescriptor(failure, 'message'))) {
    return new Error(message, {
      cause: failure,
    });
  }

  // A `$` in the text to put in would be read as a sign for what is replaced.
  failure.stack = pipe(failure.stack ?? '', String.replace(failure.message, pipe(message, String.replaceAll('$', '$$$$'))));
  failure.message = message;

  return failure;
};

/**
 * Runs a stage of a story (`step`), and in a test says its name where it fails.
 * Without this only the line of code would tell which stage it was, and that of
 * a helper several stages share would not. A reader sees the name in the panel.
 */
export const namedStep = <Context>(label: string, play: (context: Context) => Promise<void> | void, context: Context): Promise<void> => {
  if (!isInTestBrowser()) {
    return Promise.resolve(play(context));
  }

  return Effect.tryPromise({
    catch: (failure) => {
      return Cause.die(Predicate.isError(failure) ? failedIn(label, failure) : failure);
    },
    try: () => {
      return Promise.resolve(play(context));
    },
  }).pipe(Effect.catch(Effect.failCause), Effect.runPromise);
};
