import { DOCS_POSTPROCESS, docsMdxOptions } from '@microeinhundert/docs/mdx';
import { defineDocs } from 'fumadocs-mdx/macro';

import { GLOSSARY_TERMS, remarkGlossaryLinks } from '#src/shared/model/glossary-links.ts';

/**
 * The MDX pages of `content/docs/`, compiled by fumadocs-mdx when the build reaches this module (it reads `dir` and
 * `async` from this source text, so both are literals, and it cannot spread options); a page's content loads lazily,
 * when it is first rendered. The shell's options highlight code, turn `npm` blocks into tabs and keep each page's
 * processed Markdown; each page also links the first use of each glossary term to its entry on the Glossary page. A
 * plugin here changes the syntax tree in place: one that copies a node garbles the processed Markdown
 * (projects/harness-kit/apps/docs/docs/agents/writing-pages.md#where-the-content-goes).
 */
export const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    async: true,
    mdxOptions: docsMdxOptions((plugins) => {
      return [
        ...plugins,
        [
          remarkGlossaryLinks,
          {
            terms: GLOSSARY_TERMS,
          },
        ],
      ];
    }),
    postprocess: DOCS_POSTPROCESS,
  },
});
