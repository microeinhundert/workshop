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
 * An arrow drawn in the text colour, pointing to where a link leads.
 */
const ForwardArrow = (): ReactElement => {
  return (
    <svg aria-hidden="true" className="size-5 shrink-0 text-fd-primary transition-transform duration-300 ease-out group-hover:translate-x-1 group-focus-visible:translate-x-1 motion-reduce:transition-none" focusable="false" viewBox="0 0 20 20">
      <path d="M4 10h11.5M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />
    </svg>
  );
};

/**
 * One page of the docs as an entry of an index: its title and description as one link, with an arrow.
 */
const DocsLinkItem = ({ description, title, to }: DocsLink): ReactElement => {
  return (
    <Link className="group -mx-3 flex items-start gap-4 rounded-lg px-3 py-3.5 text-start transition-colors hover:bg-fd-accent" to={to}>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-medium tracking-[-0.01em] text-fd-foreground">{title}</span>
        <span className="text-sm text-pretty text-fd-muted-foreground">{description}</span>
      </span>
      <span className="pt-0.5">
        <ForwardArrow />
      </span>
    </Link>
  );
};

/**
 * One way through the docs, as an index of its pages in reading order, numbered, between hairline rules.
 */
const ReadingPathIndex = ({ anchor, lead, pages, title }: ReadingPath): ReactElement => {
  return (
    <section aria-labelledby={anchor} className="flex flex-col text-start">
      <div className="flex flex-col gap-1 border-b-[1.5px] border-fd-foreground pb-4">
        <h2 className="text-xl font-semibold tracking-[-0.015em]" id={anchor}>
          {title}
        </h2>
        <p className="text-fd-muted-foreground">{lead}</p>
      </div>
      <ol className="flex flex-col">
        {Array.map(pages, (page, index) => {
          return (
            <li className="grid grid-cols-[2rem_minmax(0,1fr)] items-baseline border-b" key={page.to}>
              <span aria-hidden="true" className="pt-3.5 text-sm text-fd-muted-foreground tabular-nums">
                {index + 1}
              </span>
              <DocsLinkItem description={page.description} title={page.title} to={page.to} />
            </li>
          );
        })}
      </ol>
    </section>
  );
};

/**
 * The top of the landing page: the name, the pitch and the two links into the docs.
 */
const Hero = (): ReactElement => {
  return (
    <header className="flex flex-col items-start gap-6 text-start">
      <h1 className="text-[clamp(2.75rem,9vw,5.25rem)] leading-[0.95] font-semibold tracking-[-0.035em] text-balance">{DOCS_TITLE}</h1>
      <p className="max-w-[40ch] text-lg text-pretty text-fd-muted-foreground sm:text-xl">{pitch}</p>
      <div className="flex flex-wrap gap-3 pt-2">
        <Link className="rounded-full bg-fd-primary px-5 py-2.5 text-sm font-medium text-fd-primary-foreground transition-opacity hover:opacity-90" to={primaryAction.to}>
          {primaryAction.label}
        </Link>
        <Link className="rounded-full border px-5 py-2.5 text-sm font-medium transition-colors hover:bg-fd-accent" to={DOCS_ROUTE}>
          Read the docs
        </Link>
      </div>
    </header>
  );
};

/**
 * The landing page of a project's sub-site: what the project is, its demo, the ways through the docs as indexes, and
 * the other main paths below one rule.
 */
const HomePage = (): ReactElement => {
  return (
    <HomeLayout {...LAYOUT_OPTIONS}>
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-16 px-5 py-14 sm:gap-20 sm:px-8 sm:py-24">
        <Hero />
        <Demo />
        <div className="grid w-full gap-14 md:grid-cols-2 md:gap-x-12">
          {Array.map(paths, (path) => {
            return <ReadingPathIndex anchor={path.anchor} key={path.anchor} lead={path.lead} pages={path.pages} title={path.title} />;
          })}
        </div>
        <nav aria-label="More of the docs" className="grid w-full gap-x-12 border-t pt-2 sm:grid-cols-3">
          {Array.map(moreLinks, (link) => {
            return <DocsLinkItem description={link.description} key={link.to} title={link.title} to={link.to} />;
          })}
        </nav>
      </div>
    </HomeLayout>
  );
};

export default HomePage;
