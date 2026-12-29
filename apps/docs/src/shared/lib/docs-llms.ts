import { Cause, Effect, Function, Option, pipe, String } from 'effect';
import { type InferPageType, llms } from 'fumadocs-core/source';
import { DOCS_TITLE, RELEASE, SITE_URL } from 'virtual:docs-site';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { coverageText } from '#src/shared/model/covered-release.ts';
import { markdownUrl } from '#src/shared/model/site-paths.ts';

/**
 * A page of the docs, as the source gives it.
 */
type DocsPage = InferPageType<typeof docsSource>;

/**
 * The paragraph that says which version of the package the docs cover, with the blank line after it; empty for a
 * project without a package.
 */
const COVERAGE = Option.match(coverageText(RELEASE), {
  onNone: Function.constant(''),
  onSome: (text) => {
    return `${text}\n\n`;
  },
});

/**
 * A page as Markdown for an agent: its title, its description as a quote, the version it covers, then its content as
 * fumadocs-mdx processed it, with the examples it embeds written out. Reading the processed content only loads the
 * compiled page; a rejection would be a defect of the build, reported as one.
 */
export const pageMarkdown = Effect.fn('pageMarkdown')(function* (page: DocsPage) {
  const content = yield* Effect.tryPromise({
    catch: Cause.die,
    try: () => {
      return page.data.getText('processed');
    },
  }).pipe(Effect.catch(Effect.failCause));

  return `# ${page.data.title ?? DOCS_TITLE}\n\n> ${page.data.description ?? ''}\n\n${COVERAGE}${content}`;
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

/**
 * The text of `llms.txt`: the index of every page, with the version the docs cover below its title.
 */
export const llmsIndex = (): string => {
  return pipe(DOCS_LLMS.index(), String.replace('\n\n', `\n\n${COVERAGE}`));
};
