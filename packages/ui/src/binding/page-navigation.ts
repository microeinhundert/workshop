import { Context, Effect, Layer, Schema } from 'effect';
import { Atom } from 'effect/reactivity';
import { navigate } from 'remix/component';

/**
 * A navigation the browser did not complete, with the cause it rejected with.
 */
export class NavigationError extends Schema.TaggedError<
  NavigationError,
  {
    readonly brand: unique symbol;
  }
>()('NavigationError', {
  cause: Schema.Unknown,
  message: Schema.String,
}) {}

/**
 * How the page moves to another location: the Remix runtime's `navigate`, which a test replaces with its own through
 * a global layer of the atom runtime (`Atom.runtime.addGlobalLayer`).
 */
export class PageNavigation extends Context.Reference<(href: string) => Promise<void>>('@studio/ui/binding/page-navigation/PageNavigation', {
  defaultValue: () => {
    return navigate;
  },
}) {}

/**
 * The runtime that navigation runs on; it provides no service of its own, so the page's default navigation applies
 * unless a global layer provides another.
 */
const navigationRuntime = Atom.runtime(Layer.empty);

/**
 * Navigates the page to another location through its `PageNavigation`. A navigation the browser aborts, for
 * example because a later one replaced it, rejects; nothing is left to do for it, so the rejection is discarded.
 */
export const navigateTo = navigationRuntime.fn((href: string) => {
  return Effect.gen(function* () {
    const go = yield* PageNavigation;

    yield* Effect.tryPromise({
      catch: (cause) => {
        return NavigationError.make({
          cause,
          message: `Could not open ${href}`,
        });
      },
      try: () => {
        return go(href);
      },
    });
  }).pipe(Effect.ignore);
});
