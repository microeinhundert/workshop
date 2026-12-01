import { Array, Effect, Option, Order, pipe, String } from 'effect';

import { DOCS_ROUTE, REPOSITORY_URL } from '#src/shared/model/docs-site.ts';
import { KitDocUntitled } from '#src/shared/model/kit-docs-failures.ts';
import { encodeJson, frontMatter, type GeneratedPage, mdxText, pageText } from '#src/shared/model/markdown.ts';

/**
 * The folder below `content/docs/` the kit's own documentation is rendered into, which only the build writes.
 */
export const KIT_DOCS_FOLDER = 'how-it-works';

/**
 * A file of `packages/harness-kit/docs/`: its name (`hooks.md`) and its text.
 */
export interface KitDoc {
  readonly name: string;
  readonly text: string;
}

/**
 * A link to another file of the kit's docs, `hooks.md` or `hooks.md#a-section`.
 */
const SIBLING_LINK = /\]\((?<name>[a-z0-9-]+)\.md(?<anchor>#[^)]*)?\)/gu;

/**
 * The link to the kit's README, which the site does not render.
 */
const README_LINK = '](../README.md)';

/**
 * The kit's README on the repository's default branch.
 */
const README_URL = `${REPOSITORY_URL}/blob/main/packages/harness-kit/README.md`;

/**
 * The page name of a doc file: its name without `.md`.
 */
const pageName = (name: string) => {
  return pipe(name, String.replace(/\.md$/u, ''));
};

/**
 * The doc's text with its links rewritten for the site: a link to another doc to that doc's page, the link to the README
 * to the README on GitHub.
 */
const siteLinks = (text: string) => {
  return pipe(text, String.replaceAll(README_LINK, `](${README_URL})`), String.replaceAll(SIBLING_LINK, `](${DOCS_ROUTE}/${KIT_DOCS_FOLDER}/$<name>$<anchor>)`));
};

/**
 * One doc of the kit as a page of the site: its first heading as the title, the rest as the body, with its links
 * rewritten and what MDX would read as code escaped.
 */
export const kitDocPage = Effect.fn('kitDocPage')(function* (doc: KitDoc) {
  const lines = String.split(doc.text, '\n');

  const title = yield* pipe(
    Array.head(lines),
    Option.filter(String.startsWith('# ')),
    Option.map(String.slice(2)),
    Effect.fromOption(() => {
      return KitDocUntitled.make({
        message: `packages/harness-kit/docs/${doc.name} does not start with a # heading, which the site takes as its title`,
      });
    }),
  );

  const header = yield* frontMatter(title, `The kit's own documentation of this slice, rendered from packages/harness-kit/docs/${doc.name}.`);

  const page: GeneratedPage = {
    file: `${KIT_DOCS_FOLDER}/${pageName(doc.name)}.mdx`,
    text: pageText(header, [pipe(Array.drop(lines, 1), Array.join('\n'), String.trim, siteLinks, mdxText)]),
  };

  return page;
});

/**
 * The docs the README's documentation list links, in its order (`docs/hooks.md`), then any other, by name.
 */
export const kitDocsOrder = (readme: string, names: readonly string[]): readonly string[] => {
  const listed = pipe(
    readme,
    String.matchAll(/\]\(docs\/(?<name>[a-z0-9-]+\.md)[#)]/gu),
    Array.fromIterable,
    Array.flatMap((match) => {
      return Option.toArray(Option.fromUndefinedOr(match.groups?.name));
    }),
    Array.dedupe,
    Array.intersection(names),
  );

  return [...listed, ...Array.sort(Array.difference(names, listed), Order.String)];
};

/**
 * The pages of the kit's docs, in the README's order, with the folder's `meta.json`.
 */
export const kitDocsPages = Effect.fn('kitDocsPages')(function* (readme: string, docs: readonly KitDoc[]) {
  const order = kitDocsOrder(
    readme,
    Array.map(docs, (doc) => {
      return doc.name;
    }),
  );

  const pages = yield* Effect.forEach(docs, kitDocPage, {
    concurrency: 1,
  });

  const meta = yield* encodeJson({
    pages: Array.map(order, pageName),
    title: 'How it works',
  });

  const metaPage: GeneratedPage = {
    file: `${KIT_DOCS_FOLDER}/meta.json`,
    text: `${meta}\n`,
  };

  return [...pages, metaPage];
});
