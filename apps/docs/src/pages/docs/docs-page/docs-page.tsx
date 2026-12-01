import { Effect, Option } from 'effect';
import { useFumadocsLoader } from 'fumadocs-core/source/client';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { DocsBody, DocsDescription, DocsTitle, DocsPage as FumadocsDocsPage } from 'fumadocs-ui/layouts/docs/page';
import { type ReactElement, use } from 'react';
import { type LoaderFunctionArgs, useLoaderData } from 'react-router';

import { docsPageData } from '#src/pages/docs/docs-page/docs-page-queries.ts';
import { docs } from '#src/shared/lib/docs-source.ts';
import { DOCS_TITLE } from '#src/shared/model/docs-site.ts';
import { LAYOUT_OPTIONS } from '#src/shared/ui/layout-options.ts';
import { MDX_COMPONENTS } from '#src/shared/ui/mdx-components.ts';

/**
 * Props of {@link DocsPageContent}: the path of the page's MDX file below `content/docs/`.
 */
interface DocsPageContentProps {
  readonly path: string;
}

/**
 * The data of the docs page the URL names, read when the build prerenders it.
 */
export const loader = ({ params }: LoaderFunctionArgs) => {
  return Effect.runPromise(docsPageData(params['*'] ?? ''));
};

/**
 * The title, description, table of contents and body of one MDX page, rendered once its compiled content has loaded.
 */
const DocsPageContent = ({ path }: DocsPageContentProps): ReactElement => {
  // The loader took the path from the same collection, so a page is always there; React's error boundary reports a
  // broken build otherwise.
  const page = Option.getOrThrow(Option.fromUndefinedOr(docs.getPage(path)));
  const { toc } = use(page.load());
  const Body = page.body;

  return (
    <FumadocsDocsPage toc={toc}>
      <title>{`${page.title} | ${DOCS_TITLE}`}</title>
      <meta content={page.description} name="description" />
      <DocsTitle>{page.title}</DocsTitle>
      <DocsDescription>{page.description}</DocsDescription>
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
  const { pageTree, path } = useFumadocsLoader(useLoaderData<typeof loader>());

  return (
    <DocsLayout {...LAYOUT_OPTIONS} tree={pageTree}>
      <DocsPageContent path={path} />
    </DocsLayout>
  );
};

export default DocsPage;
