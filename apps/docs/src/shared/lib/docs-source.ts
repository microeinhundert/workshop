import { loader } from 'fumadocs-core/source';
import { applyMdxPreset } from 'fumadocs-mdx/config';
import { defineDocs } from 'fumadocs-mdx/macro';

import { DOCS_ROUTE } from '#src/shared/model/docs-site.ts';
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
      },
      remarkNpmOptions: {
        packageManagers: [...PACKAGE_MANAGER_TABS],
        persist: {
          id: 'package-manager',
        },
      },
    }),
  },
});

/**
 * The page tree and the pages of the docs, each with its URL under the docs route.
 */
export const docsSource = loader({
  baseUrl: DOCS_ROUTE,
  source: docs.toFumadocsSource(),
});
