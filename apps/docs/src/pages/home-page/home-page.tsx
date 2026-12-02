import { Array } from 'effect';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import type { ReactElement } from 'react';
import { Link, type MetaDescriptor } from 'react-router';
import { CONTRIBUTION, DOCS_TITLE } from 'virtual:docs-site';

import type { DocsLink, ReadingPath } from '#src/shared/model/contribution.ts';
import { pageMeta } from '#src/shared/model/page-meta.ts';
import { DOCS_ROUTE } from '#src/shared/model/site-paths.ts';
import { LAYOUT_OPTIONS } from '#src/shared/ui/layout-options.ts';

/**
 * What the project's landing page says it is, as its lead and its description.
 */
const { demo: Demo, moreLinks, paths, pitch, primaryAction } = CONTRIBUTION.landing;

/**
 * The landing page's title, description and Open Graph tags.
 */
export const meta = (): readonly MetaDescriptor[] => {
  return pageMeta({
    description: pitch,
    path: '',
    title: DOCS_TITLE,
  });
};

/**
 * One page of the docs as a link with its description.
 */
const DocsLinkItem = ({ description, title, to }: DocsLink): ReactElement => {
  return (
    <Link className="flex flex-col gap-0.5 rounded-lg px-3 py-2 text-start transition-colors hover:bg-fd-accent" to={to}>
      <span className="font-medium">{title}</span>
      <span className="text-sm text-fd-muted-foreground">{description}</span>
    </Link>
  );
};

/**
 * One way through the docs, as a card with its pages in reading order.
 */
const ReadingPathCard = ({ anchor, lead, pages, title }: ReadingPath): ReactElement => {
  return (
    <section aria-labelledby={anchor} className="flex flex-col gap-2 rounded-xl border bg-fd-card p-3 text-start">
      <div className="px-3 pt-1">
        <h2 className="text-lg font-semibold" id={anchor}>
          {title}
        </h2>
        <p className="text-sm text-fd-muted-foreground">{lead}</p>
      </div>
      <ol className="flex flex-col">
        {Array.map(pages, (page) => {
          return (
            <li key={page.to}>
              <DocsLinkItem description={page.description} title={page.title} to={page.to} />
            </li>
          );
        })}
      </ol>
    </section>
  );
};

/**
 * The top of the landing page: the name, the pitch and the two buttons into the docs.
 */
const Hero = (): ReactElement => {
  return (
    <div className="flex flex-col items-center gap-4">
      <h1 className="text-3xl font-bold sm:text-4xl">{DOCS_TITLE}</h1>
      <p className="max-w-xl text-fd-muted-foreground">{pitch}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link className="rounded-full bg-fd-primary px-4 py-2.5 text-sm font-medium text-fd-primary-foreground" to={primaryAction.to}>
          {primaryAction.label}
        </Link>
        <Link className="rounded-full border px-4 py-2.5 text-sm font-medium" to={DOCS_ROUTE}>
          Read the docs
        </Link>
      </div>
    </div>
  );
};

/**
 * The landing page of a project's sub-site: what the project is, its demo, and the ways through the docs.
 */
const HomePage = (): ReactElement => {
  return (
    <HomeLayout {...LAYOUT_OPTIONS}>
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center gap-10 px-4 py-12 text-center sm:py-16">
        <Hero />
        <Demo />
        <div className="grid w-full gap-4 md:grid-cols-2">
          {Array.map(paths, (path) => {
            return <ReadingPathCard anchor={path.anchor} key={path.anchor} lead={path.lead} pages={path.pages} title={path.title} />;
          })}
        </div>
        <nav aria-label="More of the docs" className="grid w-full gap-1 sm:grid-cols-3">
          {Array.map(moreLinks, (link) => {
            return <DocsLinkItem description={link.description} key={link.to} title={link.title} to={link.to} />;
          })}
        </nav>
      </div>
    </HomeLayout>
  );
};

export default HomePage;
