import { langs } from '@pierre/highlights/langs';
import type { RehypeCodeOptions } from 'fumadocs-core/mdx-plugins';
import { applyMdxPreset } from 'fumadocs-mdx/config';

import { rehypeCellLabels } from '#src/app/vite/cell-labels.ts';
import { remarkGlossaryLinks } from '#src/app/vite/glossary-links-plugin.ts';
import { rehypeTableBreaks } from '#src/app/vite/table-breaks.ts';
import { PACKAGE_MANAGER_TABS } from '#src/shared/model/package-managers.ts';

/**
 * The `postprocess` option of a project's `defineDocs` collection: the processed Markdown of each page, its embedded
 * examples written out, kept for the files for agents and the "Copy Markdown" button.
 */
export const DOCS_POSTPROCESS = {
  includeProcessedMarkdown: true,
};

/**
 * How the code blocks of the pages are coloured.
 */
const CODE_OPTIONS = {
  // The class names a block's language, which `app.css` wraps the long lines of plain text blocks by.
  addLanguageClass: true,
  // Every language from the start. Left to itself, fumadocs loads the language of each block as it meets it, and code
  // embedded in a block (the YAML at the head of a changeset) is coloured only where another page has loaded its
  // language before: the same sources then build other pages, by the order the pages happen to compile in.
  langs: [...langs],
  // GitHub's themes whose every token keeps WCAG AA contrast on the site's code-block backgrounds; the default
  // `github-light` and `github-dark` grey their comments and redden their keywords below it.
  themes: {
    dark: 'github-dark-default',
    light: 'github-light-high-contrast',
  },
} as const satisfies RehypeCodeOptions;

/**
 * The `mdxOptions` of a project's `defineDocs` collection (fumadocs-mdx reads `dir` and `async` from the
 * source text, so the project writes those literals and cannot spread options): code blocks highlighted in
 * themes that keep WCAG AA contrast, a `text` block shown as written, an `npm` code block turned into tabs for
 * the package managers, the cells of a table labelled for where it is narrow and their code and names broken
 * where a reader would, and the project's words linked to its Glossary page where a page first uses them.
 */
export const docsMdxOptions = () => {
  return applyMdxPreset({
    rehypeCodeOptions: CODE_OPTIONS,
    rehypePlugins: [rehypeCellLabels, rehypeTableBreaks],
    remarkNpmOptions: {
      packageManagers: [...PACKAGE_MANAGER_TABS],
      persist: {
        id: 'package-manager',
      },
    },
    // After fumadocs' own plugins, so that the search index reads the prose before a link splits it.
    remarkPlugins: (plugins) => {
      return [...plugins, remarkGlossaryLinks];
    },
  });
};
