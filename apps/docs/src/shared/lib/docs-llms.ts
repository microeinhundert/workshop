import { Cause, Effect, pipe, String } from 'effect';
import { type InferPageType, llms } from 'fumadocs-core/source';
import { DOCS_TITLE, SITE_URL } from 'virtual:docs-site';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { markdownUrl } from '#src/shared/model/site-paths.ts';

/**
 * A page of the docs, as the source gives it.
 */
type DocsPage = InferPageType<typeof docsSource>;

/**
 * A page as Markdown for an agent: its title, its description as a quote, then its content as fumadocs-mdx processed
 * it, with the examples it embeds written out. Reading the processed content only loads the compiled page; a rejection
 * would be a defect of the build, reported as one.
 */
export const pageMarkdown = Effect.fn('pageMarkdown')(function* (page: DocsPage) {
  const content = yield* Effect.tryPromise({
    catch: Cause.die,
    try: () => {
      return page.data.getText('processed');
    },
  }).pipe(Effect.catch(Effect.failCause));

  return `# ${page.data.title ?? DOCS_TITLE}\n\n> ${page.data.description ?? ''}\n\n${content}`;
});

/**
 * The files for coding agents, from fumadocs: `llms.txt`, the index of every page linking its Markdown by absolute URL,
 * and `llms-full.txt`, every page as Markdown.
 */
export const DOCS_LLMS = llms(docsSource, {
  renderPage: (page) => {
    return Effect.runPromise(pageMarkdown(page));
  },
  renderUrl: (item) => {
    return pipe(SITE_URL, String.concat(pipe(markdownUrl(item.url), String.slice(1))));
  },
});
