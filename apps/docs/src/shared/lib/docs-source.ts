import { loader } from 'fumadocs-core/source';
import { applyMdxPreset } from 'fumadocs-mdx/config';
import { defineDocs } from 'fumadocs-mdx/macro';

import { DOCS_ROUTE } from '#src/shared/model/docs-site.ts';
import { GLOSSARY_TERMS, remarkGlossaryLinks } from '#src/shared/model/glossary-links.ts';
import { PACKAGE_MANAGER_TABS } from '#src/shared/model/package-managers.ts';

/**
 * The MDX pages of `content/docs/`, compiled by fumadocs-mdx when the build reaches this module; a page's content loads
 * lazily, when it is first rendered. Code blocks are highlighted by Shiki, a `text` block (the agent's messages, plain
 * output) shows as written, and an `npm` code block becomes tabs for the package managers the kit supports.
 */
export const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    async: true,
    mdxOptions: applyMdxPreset({
      rehypeCodeOptions: {
        // The class names a block's language, which `app.css` wraps the long lines of plain text blocks by.
        addLanguageClass: true,
        // GitHub's themes whose every token keeps WCAG AA contrast on the site's code-block backgrounds; the default
        // `github-light` and `github-dark` grey their comments and redden their keywords below it
        // (`tests/app/routes.accessibility.build.test.ts`).
        themes: {
          dark: 'github-dark-default',
          light: 'github-light-high-contrast',
        },
      },
      remarkNpmOptions: {
        packageManagers: [...PACKAGE_MANAGER_TABS],
        persist: {
          id: 'package-manager',
        },
      },
      // Each page links the first use of each glossary term to its entry on the Glossary page. A plugin here changes the
      // syntax tree in place: one that copies a node garbles the processed Markdown below (README, "Files for search
      // engines and coding agents").
      remarkPlugins: (plugins) => {
        return [
          ...plugins,
          [
            remarkGlossaryLinks,
            {
              terms: GLOSSARY_TERMS,
            },
          ],
        ];
      },
    }),
    // The Markdown of each page, its embedded examples written out, which the files for agents and the "Copy
    // Markdown" button serve (`docs-llms.ts`).
    postprocess: {
      includeProcessedMarkdown: true,
    },
  },
});

/**
 * The page tree and the pages of the docs, each with its URL under the docs route.
 */
export const docsSource = loader({
  baseUrl: DOCS_ROUTE,
  source: docs.toFumadocsSource(),
});
