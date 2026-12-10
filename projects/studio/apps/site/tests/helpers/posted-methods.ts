import { Array, Effect, MutableRef, Predicate } from 'effect';

/**
 * Records the method of every request or notification a message event carries into the list.
 */
const recordingMethodsInto = (posted: MutableRef.MutableRef<readonly string[]>) => {
  return (event: MessageEvent) => {
    if (Predicate.hasProperty(event.data, 'method') && Predicate.isString(event.data.method)) {
      MutableRef.update(posted, Array.append(event.data.method));
    }
  };
};

/**
 * The methods of the requests and notifications posted to the test window, in order, which is where a widget's posts to
 * its parent land in the test document, since the window is its own parent there; listens until the test's scope
 * closes.
 */
export const postedMethods = Effect.gen(function* () {
  const posted = MutableRef.make<readonly string[]>([]);
  const listener = recordingMethodsInto(posted);

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      globalThis.addEventListener('message', listener);
    }),
    () => {
      return Effect.sync(() => {
        globalThis.removeEventListener('message', listener);
      });
    },
  );

  return posted;
});
