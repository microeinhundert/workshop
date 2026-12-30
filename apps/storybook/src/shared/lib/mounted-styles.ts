import { Array, Effect, Function } from 'effect';

/**
 * Puts a stylesheet into the page and waits for the typefaces it brings, which a browser otherwise only fetches once
 * something is written in them: a story would be measured and pictured in another. Gives back what takes it out again.
 */
export const mountedStyles = Effect.fnUntraced(function* (styles: string) {
  const before = Array.fromIterable(document.fonts);
  const element = document.createElement('style');

  element.append(styles);
  document.head.append(element);

  const brought = Array.differenceWith<FontFace>(Object.is)(document.fonts, before);

  // One that cannot be read leaves the story to the browser, which draws the next one its rule names.
  yield* Effect.forEach(
    brought,
    (face) => {
      return Effect.tryPromise({
        catch: Function.constVoid,
        try: () => {
          return face.load();
        },
      }).pipe(Effect.ignore);
    },
    {
      concurrency: 'unbounded',
      discard: true,
    },
  );

  return () => {
    element.remove();
  };
});
