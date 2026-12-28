import { applyMdxPreset } from 'fumadocs-mdx/config';

import { rehypeCellLabels } from '#src/app/vite/cell-labels.ts';
import { rehypeTableBreaks } from '#src/app/vite/table-breaks.ts';
import { PACKAGE_MANAGER_TABS } from '#src/shared/model/package-managers.ts';

/**
 * The remark plugins a project adds to fumadocs' own, as `applyMdxPreset` takes them: a function from the plugins so
 * far to the plugins to run. A plugin changes the page's syntax tree in place: one that copies a node garbles the
 * processed Markdown the files for agents and the "Copy Markdown" button serve.
 */
type RemarkPlugins = NonNullable<NonNullable<Parameters<typeof applyMdxPreset>[0]>['remarkPlugins']>;

/**
 * The `postprocess` option of a project's `defineDocs` collection: the processed Markdown of each page, its embedded
 * examples written out, kept for the files for agents and the "Copy Markdown" button.
 */
export const DOCS_POSTPROCESS = {
  includeProcessedMarkdown: true,
};

/**
 * The `mdxOptions` of a project's `defineDocs` collection (fumadocs-mdx reads `dir` and `async` from the source text,
 * so the project writes those literals and cannot spread options): code blocks highlighted by Shiki in themes that keep
 * WCAG AA contrast, a `text` block shown as written, an `npm` code block turned into tabs for the package managers, the
 * cells of a table labelled for where it is narrow and their code and names broken where a reader would, and the
 * project's remark plugins.
 */
export const docsMdxOptions = (remarkPlugins: RemarkPlugins) => {
  return applyMdxPreset({
    rehypeCodeOptions: {
      // The class names a block's language, which `app.css` wraps the long lines of plain text blocks by.
      addLanguageClass: true,
      // GitHub's themes whose every token keeps WCAG AA contrast on the site's code-block backgrounds; the default
      // `github-light` and `github-dark` grey their comments and redden their keywords below it.
      themes: {
        dark: 'github-dark-default',
        light: 'github-light-high-contrast',
      },
    },
    rehypePlugins: [rehypeCellLabels, rehypeTableBreaks],
    remarkNpmOptions: {
      packageManagers: [...PACKAGE_MANAGER_TABS],
      persist: {
        id: 'package-manager',
      },
    },
    remarkPlugins,
  });
};
