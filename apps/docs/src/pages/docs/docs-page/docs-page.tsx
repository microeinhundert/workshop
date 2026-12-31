import { Effect, Option, Predicate } from 'effect';
import { useFumadocsLoader } from 'fumadocs-core/source/client';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { DocsBody, DocsDescription, DocsPage, DocsTitle, MarkdownCopyButton } from 'fumadocs-ui/layouts/docs/page';
import { type ReactElement, use } from 'react';
import { type LoaderFunctionArgs, type MetaDescriptor, useLoaderData } from 'react-router';
import { CONTRIBUTION, RELEASE } from 'virtual:docs-site';

import { docsPageData } from '#src/pages/docs/docs-page/docs-page-queries.ts';
import { pageMeta, type PageSummary } from '#src/shared/model/page-meta.ts';
import { markdownUrl } from '#src/shared/model/site-paths.ts';
import { LAYOUT_OPTIONS } from '#src/shared/ui/layout-options.ts';
import { MDX_COMPONENTS } from '#src/shared/ui/mdx-components.ts';
import { SentenceText } from '#src/shared/ui/sentence-text.tsx';
import { UnreleasedNotice } from '#src/shared/ui/unreleased-notice.tsx';

/**
 * Props of {@link DocsPageContent}: the path of the page's MDX file below `content/docs/`, the URL of its Markdown
 * below the base path, and its title and description as the loader read them.
 */
interface DocsPageContentProps {
  readonly markdownHref: string;
  readonly path: string;
  readonly summary: PageSummary;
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
 * The title, description, "Copy Markdown" button, table of contents and body of one MDX page, rendered once its
 * compiled content has loaded. It links no outside AI tool: agents read the page as Markdown, or `llms.txt`.
 */
const DocsPageContent = ({ markdownHref, path, summary }: DocsPageContentProps): ReactElement => {
  // The loader took the path from the same collection, so a page is always
  // there; React's error boundary reports a broken build otherwise.
  const page = Option.getOrThrow(Option.fromUndefinedOr(CONTRIBUTION.docs.client().getPage(path)));
  const { toc } = use(page.load());
  const Body = page.body;

  return (
    <DocsPage toc={toc}>
      <DocsTitle className="tracking-[-0.02em] text-balance">{summary.title}</DocsTitle>
      <DocsDescription className="mb-0 text-base text-pretty">
        <SentenceText text={summary.description} />
      </DocsDescription>
      <div className="mt-2 mb-2 flex flex-row flex-wrap items-center gap-2 border-b pb-6">
        <MarkdownCopyButton markdownUrl={markdownHref} />
      </div>
      <DocsBody>
        <UnreleasedNotice release={RELEASE} />
        <Body components={MDX_COMPONENTS} />
      </DocsBody>
    </DocsPage>
  );
};

/**
 * A docs page inside the docs layout, with the sidebar of every page and the search in its navigation.
 */
const DocsPageRoute = (): ReactElement => {
  const { pageTree, path, summary } = useFumadocsLoader(useLoaderData<typeof loader>());
  // Below the base path: fumadocs' button puts Vite's base in front of it, so the base here would be doubled.
  const markdownHref = markdownUrl(`/${summary.path}`);

  return (
    <DocsLayout {...LAYOUT_OPTIONS} tree={pageTree}>
      <DocsPageContent markdownHref={markdownHref} path={path} summary={summary} />
    </DocsLayout>
  );
};

export default DocsPageRoute;
