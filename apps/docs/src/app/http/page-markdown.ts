import { Array, Effect, Function, Option, pipe, String } from 'effect';

import { pageMarkdown } from '#src/shared/lib/docs-llms.ts';
import { docsSource } from '#src/shared/lib/docs-source.ts';
import { DOCS_ROUTE } from '#src/shared/model/site-paths.ts';

/**
 * What the route reads of its URL: the path below the Markdown route, `docs/guides/testing.md`.
 */
interface PageMarkdownArgs {
  readonly params: {
    readonly [key: string]: string | undefined;
  };
}

/**
 * The slugs of the docs page a Markdown path names: its path without `.md`, split at slashes, below the docs route's
 * own segment; none for a path outside the docs route.
 */
const slugsOf = (splat: string) => {
  const segments = pipe(splat, String.replace(/\.md$/u, ''), String.split('/'));

  if (Array.headNonEmpty(segments) !== pipe(DOCS_ROUTE, String.slice(1))) {
    return Option.none();
  }

  return Option.some(pipe(segments, Array.tailNonEmpty, Array.filter(String.isNonEmpty)));
};

/**
 * The answer for a path that names no docs page.
 */
const NOT_FOUND = Effect.sync(() => {
  return new Response('No such page.', {
    status: 404,
  });
});

/**
 * The Markdown of one docs page, for agents and the page's "Copy Markdown" button, prerendered to a static file; a
 * path that names no page answers 404.
 */
export const loader = ({ params }: PageMarkdownArgs): Promise<Response> => {
  const page = Option.flatMap(slugsOf(params['*'] ?? ''), (slugs) => {
    return Option.fromUndefinedOr(docsSource.getPage([...slugs]));
  });

  return Option.match(page, {
    onNone: Function.constant(NOT_FOUND),
    onSome: (found) => {
      return Effect.map(pageMarkdown(found), (text) => {
        return new Response(text, {
          headers: {
            'content-type': 'text/markdown; charset=utf-8',
          },
        });
      });
    },
  }).pipe(Effect.runPromise);
};
