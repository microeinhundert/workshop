import { HomeLayout } from 'fumadocs-ui/layouts/home';
import type { ReactElement } from 'react';
import { Link, type MetaDescriptor } from 'react-router';
import { DOCS_TITLE } from 'virtual:docs-site';

import { DOCS_ROUTE } from '#src/shared/model/site-paths.ts';
import { LAYOUT_OPTIONS } from '#src/shared/ui/layout-options.ts';

/**
 * The title of the page for a path the site has no page at.
 */
export const meta = (): readonly MetaDescriptor[] => {
  return [
    {
      title: `Not found | ${DOCS_TITLE}`,
    },
  ];
};

/**
 * The page for a path the site has no page at, with the way back into the docs.
 */
const NotFoundPage = (): ReactElement => {
  return (
    <HomeLayout {...LAYOUT_OPTIONS}>
      <main className="flex flex-1 flex-col items-center justify-center gap-4 p-4 text-center">
        <h1 className="text-xl font-bold">Not found</h1>
        <p className="text-fd-muted-foreground">There is no page at this address.</p>
        <Link className="rounded-full bg-fd-primary px-4 py-2.5 text-sm font-medium text-fd-primary-foreground" to={DOCS_ROUTE}>
          Back to the docs
        </Link>
      </main>
    </HomeLayout>
  );
};

export default NotFoundPage;
