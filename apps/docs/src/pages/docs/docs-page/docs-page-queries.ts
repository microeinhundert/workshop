import { Array, Cause, Effect, pipe, String } from 'effect';

import { docsSource } from '#src/shared/lib/docs-source.ts';

/**
 * The slugs of a docs URL: its path below the docs route, split at slashes, without empty parts.
 */
const slugsOf = (splat: string): readonly string[] => {
  return pipe(splat, String.split('/'), Array.filter(String.isNonEmpty));
};

/**
 * What a docs page renders: the serialized page tree of the sidebar and the path of the page's MDX file below
 * `content/docs/`. It fails with `NoSuchElementError` for a URL that names no page, which only a prerender of a path the
 * content does not have reaches, and so fails the build.
 */
export const docsPageData = Effect.fn('docsPageData')(function* (splat: string) {
  const page = yield* Effect.fromNullishOr(docsSource.getPage([...slugsOf(splat)]));

  // Serializing a page tree only walks it; a rejection would be a defect of fumadocs, reported as one.
  const pageTree = yield* Effect.tryPromise({
    catch: Cause.die,
    try: () => {
      return docsSource.serializePageTree(docsSource.getPageTree());
    },
  }).pipe(Effect.catch(Effect.failCause));

  return {
    pageTree,
    path: page.path,
  };
});
