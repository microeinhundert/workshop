import { Effect, Option, pipe, Predicate, String } from 'effect';
import { useFumadocsLoader } from 'fumadocs-core/source/client';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { DocsBody, DocsDescription, DocsTitle, DocsPage as FumadocsDocsPage, MarkdownCopyButton, ViewOptionsPopover } from 'fumadocs-ui/layouts/docs/page';
import { type ReactElement, use } from 'react';
import { type LoaderFunctionArgs, type MetaDescriptor, useLoaderData } from 'react-router';

import { docsPageData } from '#src/pages/docs/docs-page/docs-page-queries.ts';
import { docs } from '#src/shared/lib/docs-source.ts';
import { markdownUrl, SITE_BASE } from '#src/shared/model/docs-site.ts';
import { pageMeta, type PageSummary } from '#src/shared/model/page-meta.ts';
import { LAYOUT_OPTIONS } from '#src/shared/ui/layout-options.ts';
import { MDX_COMPONENTS } from '#src/shared/ui/mdx-components.ts';

/**
 * Props of {@link DocsPageContent}: the path of the page's MDX file below `content/docs/`, and the URL of its Markdown.
 */
interface DocsPageContentProps {
  readonly markdownHref: string;
  readonly path: string;
}

/**
 * What the page's head reads of its route: what its loader read, none when it failed.
 */
interface DocsPageMetaArgs {
  readonly loaderData?: {
    readonly summary: PageSummary;
  };
}

/**
 * The data of the docs page the URL names, read when the build prerenders it.
 */
export const loader = ({ params }: LoaderFunctionArgs) => {
  return Effect.runPromise(docsPageData(params['*'] ?? ''));
};

/**
 * The page's title, description, Open Graph tags and canonical URL, from what its loader read.
 */
export const meta = ({ loaderData }: DocsPageMetaArgs): readonly MetaDescriptor[] => {
  if (Predicate.isUndefined(loaderData)) {
    return [];
  }

  return pageMeta(loaderData.summary);
};

/**
 * The title, description, Markdown actions (copy the page as Markdown, open it or hand it to an assistant), table of
 * contents and body of one MDX page, rendered once its compiled content has loaded.
 */
const DocsPageContent = ({ markdownHref, path }: DocsPageContentProps): ReactElement => {
  // The loader took the path from the same collection, so a page is always there; React's error boundary reports a
  // broken build otherwise.
  const page = Option.getOrThrow(Option.fromUndefinedOr(docs.getPage(path)));
  const { toc } = use(page.load());
  const Body = page.body;

  return (
    <FumadocsDocsPage toc={toc}>
      <DocsTitle>{page.title}</DocsTitle>
      <DocsDescription>{page.description}</DocsDescription>
      <div className="flex flex-row flex-wrap items-center gap-2 border-b pb-6">
        <MarkdownCopyButton markdownUrl={markdownHref} />
        <ViewOptionsPopover markdownUrl={markdownHref} />
      </div>
      <DocsBody>
        <Body components={MDX_COMPONENTS} />
      </DocsBody>
    </FumadocsDocsPage>
  );
};

/**
 * A docs page inside the docs layout, with the sidebar of every page and the search in its navigation.
 */
const DocsPage = (): ReactElement => {
  const { pageTree, path, summary } = useFumadocsLoader(useLoaderData<typeof loader>());
  const markdownHref = pipe(SITE_BASE, String.slice(0, -1), String.concat(markdownUrl(`/${summary.path}`)));

  return (
    <DocsLayout {...LAYOUT_OPTIONS} tree={pageTree}>
      <DocsPageContent markdownHref={markdownHref} path={path} />
    </DocsLayout>
  );
};

export default DocsPage;
