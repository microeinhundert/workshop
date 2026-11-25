import { Context, Effect, Layer, Schema } from 'effect';
import { Atom } from 'effect/reactivity';
import { updateUrl, type UpdateUrlOptions } from 'remix/component';

/**
 * An address update the browser did not apply, with the cause it rejected with.
 */
export class AddressError extends Schema.TaggedError<
  AddressError,
  {
    readonly brand: unique symbol;
  }
>()('AddressError', {
  cause: Schema.Unknown,
  message: Schema.String,
}) {}

/**
 * How the page reflects what it shows in its address without loading anything: the Remix runtime's `updateUrl`,
 * which a test replaces with its own through a global layer of the atom runtime (`Atom.runtime.addGlobalLayer`).
 */
export class PageUrl extends Context.Reference<(href: string, options?: UpdateUrlOptions) => Promise<AbortSignal>>('@studio/ui/lib/page-url/PageUrl', {
  defaultValue: () => {
    return updateUrl;
  },
}) {}

/**
 * An address for the page and how it enters the browser's history: `push` adds an entry that Back returns from,
 * `replace` rewrites the current one.
 */
export interface PageAddress {
  readonly history: 'push' | 'replace';
  readonly href: string;
}

/**
 * The runtime the address updates run on; it provides no service of its own, so the page's default `updateUrl`
 * applies unless a global layer provides another.
 */
const pageUrlRuntime = Atom.runtime(Layer.empty);

/**
 * Shows an address in the browser for state the page rendered itself, such as the image an in-page viewer shows,
 * without fetching or rendering. An update the browser rejects, such as one a navigation interrupts, has nothing left
 * to do, so its failure is discarded; one a later update supersedes resolves on its own.
 */
export const showAddress = pageUrlRuntime.fn(({ history, href }: PageAddress) => {
  return Effect.gen(function* () {
    const update = yield* PageUrl;

    yield* Effect.tryPromise({
      catch: (cause) => {
        return AddressError.make({
          cause,
          message: `Could not show ${href}`,
        });
      },
      try: () => {
        return update(href, {
          history,
        });
      },
    });
  }).pipe(Effect.ignore);
});
