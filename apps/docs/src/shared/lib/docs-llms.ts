import { Array, Cause, Effect, Function, Option, pipe, Predicate, String } from 'effect';
import { type InferPageType, llms, type LLMsConfig } from 'fumadocs-core/source';
import { DOCS_TITLE, RELEASE, SITE_URL } from 'virtual:docs-site';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { coverageText } from '#src/shared/model/covered-release.ts';
import { markdownRoute } from '#src/shared/model/site-paths.ts';

/**
 * A page of the docs, as the source gives it.
 */
type DocsPage = InferPageType<typeof docsSource>;

/**
 * The sentence that says which version of the package the docs cover; empty for a project without a package.
 */
const COVERAGE = pipe(coverageText(RELEASE), Option.getOrElse(Function.constant('')));

/**
 * A page as Markdown for an agent: its title, its description as a quote, the version it covers, then its content as
 * fumadocs-mdx processed it, with the examples it embeds written out. Reading the processed content only loads the
 * compiled page; a rejection would be a defect of the build, reported as one.
 */
const pageMarkdown = Effect.fn('pageMarkdown')(function* (page: DocsPage) {
  const content = yield* Effect.tryPromise({
    catch: Cause.die,
    try: () => {
      return page.data.getText('processed');
    },
  }).pipe(Effect.catch(Effect.failCause));

  return Array.join([`# ${page.data.title ?? DOCS_TITLE}`, `> ${page.data.description ?? ''}`, ...Array.filter([COVERAGE], String.isNonEmpty), content], '\n\n');
});

/**
 * What `llms.txt` says of a page or a folder, and at its top of the docs as a whole: the version they cover.
 */
const describe: NonNullable<LLMsConfig['renderDescription']> = (node) => {
  if (node.type !== 'page' && node.type !== 'folder') {
    return COVERAGE;
  }

  if (!Predicate.isString(node.description)) {
    return '';
  }

  return node.description;
};

/**
 * The files for coding agents, from fumadocs: `llms.txt`, the index of every page linking its Markdown by
 * absolute URL, `llms-full.txt`, every page as Markdown, and the Markdown of each page. The sidebar's
 * tabs are no sections of the index, whose own `llms-full.txt` it would link: the site serves none.
 */
const DOCS_LLMS = llms(docsSource, {
  renderDescription: describe,
  renderPage: (page) => {
    return Effect.runPromise(pageMarkdown(page));
  },
  renderUrl: (item) => {
    return pipe(SITE_URL, String.concat(pipe(markdownRoute(item.url), String.slice(1))));
  },
  section: Function.constFalse,
});

/**
 * The answer of a route that serves one of the files for agents, by the file's path as fumadocs
 * names it (`/llms.txt`, `/docs/guides/testing.md`): 404 for a path without one. Serving only
 * renders the compiled pages; a rejection would be a defect of the build, reported as one.
 */
export const agentFile = (path: string): Promise<Response> => {
  return Effect.tryPromise({
    catch: Cause.die,
    try: () => {
      return DOCS_LLMS.serve(path);
    },
  }).pipe(
    Effect.catch(Effect.failCause),
    Effect.map((response) => {
      return (
        response ??
        new Response('No such page.', {
          status: 404,
        })
      );
    }),
    Effect.runPromise,
  );
};
