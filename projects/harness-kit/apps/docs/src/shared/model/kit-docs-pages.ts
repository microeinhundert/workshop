import { encodeJson, frontMatter, type GeneratedPage, mdxText, pageText } from '@microeinhundert/docs/shared/model/markdown.ts';
import { DOCS_ROUTE } from '@microeinhundert/docs/shared/model/site-paths.ts';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Effect, Option, Order, pipe, Predicate, String } from 'effect';

import { KitDocTablePipe, KitDocUntitled } from '#src/shared/model/kit-docs-failures.ts';
import { PROFILE } from '#src/shared/model/profile.ts';

/**
 * The folder below `content/docs/` the kit's own documentation is rendered into, which only the build writes: the
 * site's last section, Internals, for whoever works on harness-kit itself.
 */
export const KIT_DOCS_FOLDER = 'internals';

/**
 * The page of the site a reader who uses harness-kit reads instead of a doc of the kit, by the doc's file name; a doc
 * without one documents only how the kit is built.
 */
export const KIT_DOC_READER_PAGES = LookupTable.make({
  'command.md': '/docs/policies/commands',
  'configuration.md': '/docs/concepts/configuration',
  'forge-and-tracker.md': '/docs/adapters/github',
  'format.md': '/docs/policies/formatting',
  'gates.md': '/docs/policies/gates',
  'guards.md': '/docs/policies/git-and-forge',
  'hand-off.md': '/docs/policies/stop-checks-and-hand-off',
  'hooks.md': '/docs/getting-started/how-a-hook-call-is-decided',
  'package-manager.md': '/docs/concepts/projects-and-stacks',
  'paths.md': '/docs/policies/paths',
  'power.md': '/docs/policies/keep-awake',
  'project.md': '/docs/concepts/projects-and-stacks',
  'protection.md': '/docs/policies/protection',
  'protocol.md': '/docs/adapters/protocol',
  'session-start.md': '/docs/policies/session-start',
  'session.md': '/docs/concepts/sessions-and-stop-checks',
});

/**
 * The kit's README on the repository's default branch.
 */
const README_URL = `${PROFILE.repositoryUrl}/blob/main/packages/harness-kit/README.md`;

/**
 * What a page of Internals opens with: who it is for, and the page of the site a reader using the kit reads instead.
 */
const readerLead = (name: string) => {
  const forContributors = `This page is part of Internals, the [kit's own documentation](${README_URL}): it records how harness-kit implements this part, for whoever changes the kit, and lists its source files, relative to \`projects/harness-kit/packages/harness-kit/\`, under "Where it lives".`;

  return pipe(
    KIT_DOC_READER_PAGES.lookup(name),
    Option.match({
      onNone: () => {
        return `> ${forContributors}`;
      },
      onSome: (page) => {
        return `> ${forContributors} To use it, read [its page in the guide](${page}).`;
      },
    }),
  );
};

/**
 * A file of `projects/harness-kit/packages/harness-kit/docs/`: its name (`hooks.md`) and its text.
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
 * A link to harness-kit's glossary, which the site does not render, with the section it points at: any relative path
 * up to a `GLOSSARY.md`, so the link holds wherever the kit's docs sit.
 */
const GLOSSARY_LINK = /\]\((?:\.\.\/)+(?:[\w-]+\/)*GLOSSARY\.md(?<anchor>#[^)]*)?\)/gu;

/**
 * harness-kit's glossary on the repository's default branch.
 */
const GLOSSARY_URL = `${PROFILE.repositoryUrl}/blob/main/projects/harness-kit/GLOSSARY.md`;

/**
 * An image of the kit's docs, a diagram of `docs/diagrams/`.
 */
const DIAGRAM_LINK = /\]\(diagrams\/(?<file>[a-z0-9-]+\.svg)\)/gu;

/**
 * The folder of the kit's diagrams as a page of `content/docs/internals/` reaches it, for the build to bundle them.
 */
const DIAGRAMS_FROM_PAGE = '../../../../../packages/harness-kit/docs/diagrams';

/**
 * The page name of a doc file: its name without `.md`.
 */
const pageName = (name: string) => {
  return pipe(name, String.replace(/\.md$/u, ''));
};

/**
 * The doc's text with its links rewritten for the site: a link to another doc to that doc's page, the links to the README
 * and the glossary to those files on GitHub, and a diagram to its file, which the build bundles.
 */
const siteLinks = (text: string) => {
  return pipe(
    text,
    String.replaceAll(README_LINK, `](${README_URL})`),
    String.replaceAll(GLOSSARY_LINK, `](${GLOSSARY_URL}$<anchor>)`),
    String.replaceAll(DIAGRAM_LINK, `](${DIAGRAMS_FROM_PAGE}/$<file>)`),
    String.replaceAll(SIBLING_LINK, `](${DOCS_ROUTE}/${KIT_DOCS_FOLDER}/$<name>$<anchor>)`),
  );
};

/**
 * The line each doc opens with on GitHub, which names the kit's documentation it is part of; the site's own lead says
 * the same, so the page keeps that one.
 */
const isDocsIntro = (line: string) => {
  return pipe(line, String.startsWith('Part of the [`@microeinhundert/harness-kit` documentation](../README.md)'));
};

/**
 * A line that opens or closes a fenced code block.
 */
const FENCE = /^\s*(?:`{3,}|~{3,})/u;

/**
 * A `|` without a backslash before it.
 */
const UNESCAPED_PIPE = /(?<!\\)\|/u;

/**
 * Whether a line outside code blocks is a row of a table with an unescaped `|` inside one of its code spans, which
 * GitHub and the site both read as the end of the cell, since GFM splits a row before it reads its code spans.
 */
const hasCodeSpanPipe = (line: string) => {
  if (!pipe(line, String.trimStart, String.startsWith('|'))) {
    return false;
  }

  return Array.some(String.split(line, '`'), (part, index) => {
    return index % 2 === 1 && UNESCAPED_PIPE.test(part);
  });
};

/**
 * The numbers of a doc's table rows that have an unescaped `|` inside a code span, outside fenced code blocks.
 */
const codeSpanPipeLines = (lines: readonly string[]) => {
  const [, found] = Array.mapAccum(lines, false, (fenced, line, index) => {
    if (FENCE.test(line)) {
      return [!fenced, Option.none<number>()];
    }

    return [fenced, !fenced && hasCodeSpanPipe(line) ? Option.some(index + 1) : Option.none<number>()];
  });

  return Array.getSomes(found);
};

/**
 * One doc of the kit as a page of the site: its first heading as the title, the rest as the body, with its links
 * rewritten and what MDX would read as code escaped. A table row with an unescaped `|` inside a code span fails the
 * page: the pipe ends the cell, on GitHub as on the site, where MDX may then fail on what the cell left open.
 */
export const kitDocPage = Effect.fn('kitDocPage')(function* (doc: KitDoc) {
  const lines = String.split(doc.text, '\n');

  const title = yield* pipe(
    Array.head(lines),
    Option.filter(String.startsWith('# ')),
    Option.map(String.slice(2)),
    Effect.fromOption(() => {
      return KitDocUntitled.make({
        message: `projects/harness-kit/packages/harness-kit/docs/${doc.name} does not start with a # heading, which the site takes as its title`,
      });
    }),
  );

  const pipeLines = codeSpanPipeLines(lines);

  if (Array.isReadonlyArrayNonEmpty(pipeLines)) {
    return yield* KitDocTablePipe.make({
      message: `${Array.join(
        Array.map(pipeLines, (line) => {
          return `projects/harness-kit/packages/harness-kit/docs/${doc.name}:${line}`;
        }),
        ', ',
      )}: a | inside a code span of a table row ends the cell, on GitHub as on the site; write it \\| there, which both show as |`,
    });
  }

  const header = yield* frontMatter(title, `How harness-kit implements this part, for contributors: rendered from projects/harness-kit/packages/harness-kit/docs/${doc.name}.`);

  const page: GeneratedPage = {
    file: `${KIT_DOCS_FOLDER}/${pageName(doc.name)}.mdx`,
    text: pageText(header, [readerLead(doc.name), pipe(Array.drop(lines, 1), Array.filter(Predicate.not(isDocsIntro)), Array.join('\n'), String.trim, siteLinks, mdxText)]),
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
    title: 'Internals',
  });

  const metaPage: GeneratedPage = {
    file: `${KIT_DOCS_FOLDER}/meta.json`,
    text: `${meta}\n`,
  };

  return [...pages, metaPage];
});
