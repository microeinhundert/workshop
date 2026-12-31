import { Array, Cause, Effect, pipe, Predicate, String } from 'effect';
import { type Node, type Root, visit } from 'fumadocs-core/page-tree';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { plainSentence } from '#src/shared/model/inline-code.ts';

/**
 * The slugs of a docs URL: its path below the docs route, split at slashes, without empty parts.
 */
const slugsOf = (splat: string): readonly string[] => {
  return pipe(splat, String.split('/'), Array.filter(String.isNonEmpty));
};

/**
 * A copy of a part of the page tree, whose description, if it has one, is in words alone.
 */
const withPlainDescription = <Part extends Node | Root>(part: Part): Part => {
  const copy = Predicate.hasProperty(part, 'children')
    ? {
        ...part,
        children: [...part.children],
      }
    : {
        ...part,
      };

  if (Predicate.hasProperty(copy, 'description') && Predicate.isString(copy.description)) {
    return {
      ...copy,
      description: plainSentence(copy.description),
    };
  }

  return copy;
};

/**
 * The page tree of the layout. The links to the page before and after show a page's description and set no
 * code, so it stands there in words alone; the source's own tree keeps it for the Markdown of `llms.txt`.
 */
const LAYOUT_TREE = visit(docsSource.getPageTree(), withPlainDescription);

/**
 * What a docs page renders: the serialized page tree of the sidebar, the path of the page's MDX file below
 * `content/docs/`, and what its head says of it (`summary`: its title, its description and its path below the site's
 * base, for `pageMeta`). It fails with `NoSuchElementError` for a URL that names no page, which only a prerender of a
 * path the content does not have reaches, and so fails the build.
 */
export const docsPageData = Effect.fn('docsPageData')(function* (splat: string) {
  const page = yield* Effect.fromNullishOr(docsSource.getPage([...slugsOf(splat)]));

  // Serializing a page tree only walks it; a rejection would be a defect of fumadocs, reported as one.
  const pageTree = yield* Effect.tryPromise({
    catch: Cause.die,
    try: () => {
      return docsSource.serializePageTree(LAYOUT_TREE);
    },
  }).pipe(Effect.catch(Effect.failCause));

  return {
    pageTree,
    path: page.path,
    summary: {
      description: page.data.description ?? '',
      path: pipe(page.url, String.slice(1)),
      title: page.data.title ?? '',
    },
  };
});
