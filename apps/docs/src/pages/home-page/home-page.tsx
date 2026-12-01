import { HomeLayout } from 'fumadocs-ui/layouts/home';
import type { ReactElement } from 'react';
import { Link, type MetaDescriptor } from 'react-router';

import { DOCS_ROUTE, DOCS_TITLE } from '#src/shared/model/docs-site.ts';
import { LAYOUT_OPTIONS } from '#src/shared/ui/layout-options.ts';

/**
 * What the landing page says harness-kit is, as its lead and its description.
 */
const PITCH = 'Guardrails for coding agents: Claude Code hooks answered by one command line, configured in TypeScript, with Policies you can write yourself on Effect.';

/**
 * The landing page's title and description.
 */
export const meta = (): readonly MetaDescriptor[] => {
  return [
    {
      title: DOCS_TITLE,
    },
    {
      content: PITCH,
      name: 'description',
    },
  ];
};

/**
 * The landing page: what harness-kit is, and the way into the docs.
 */
const HomePage = (): ReactElement => {
  return (
    <HomeLayout {...LAYOUT_OPTIONS}>
      <main className="flex flex-1 flex-col items-center justify-center gap-4 p-4 text-center">
        <h1 className="text-3xl font-bold">{DOCS_TITLE}</h1>
        <p className="max-w-xl text-fd-muted-foreground">{PITCH}</p>
        <Link className="rounded-full bg-fd-primary px-4 py-2.5 text-sm font-medium text-fd-primary-foreground" to={DOCS_ROUTE}>
          Read the docs
        </Link>
      </main>
    </HomeLayout>
  );
};

export default HomePage;
