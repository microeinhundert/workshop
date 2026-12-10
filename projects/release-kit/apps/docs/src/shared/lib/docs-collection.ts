import { DOCS_POSTPROCESS, docsMdxOptions } from '@microeinhundert/docs/app/vite/mdx-options.ts';
import { defineDocs } from 'fumadocs-mdx/macro';

/**
 * The MDX pages of `content/docs/`, compiled by fumadocs-mdx when the build reaches this module (it reads `dir` and
 * `async` from this source text, so both are literals, and it cannot spread options); a page's content loads lazily,
 * when it is first rendered. The shell's options highlight code, turn `npm` blocks into tabs and keep each page's
 * processed Markdown.
 */
export const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    async: true,
    mdxOptions: docsMdxOptions((plugins) => {
      return plugins;
    }),
    postprocess: DOCS_POSTPROCESS,
  },
});
