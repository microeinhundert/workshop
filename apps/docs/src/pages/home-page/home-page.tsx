import { Array } from 'effect';
import { CodeBlock, Pre } from 'fumadocs-ui/components/codeblock';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import type { ReactElement, ReactNode } from 'react';
import { Link, type MetaDescriptor } from 'react-router';
import { CONTRIBUTION, DOCS_TITLE } from 'virtual:docs-site';

import type { DocsHighlight, DocsLink, ReadingPath } from '#src/shared/model/contribution.ts';
import { pageMeta } from '#src/shared/model/page-meta.ts';
import { DOCS_ROUTE } from '#src/shared/model/site-paths.ts';
import { LAYOUT_OPTIONS } from '#src/shared/ui/layout-options.ts';

/**
 * What the project's landing page says it is, as its lead and its description.
 */
const { backdrop: Backdrop, demo: Demo, headline, highlights, install, moreLinks, paths, pitch, primaryAction } = CONTRIBUTION.landing;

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
 * Props of {@link Band}: its heading's anchor and title, its lead and its content.
 */
interface BandProps {
  readonly anchor: string;
  readonly children: ReactNode;
  readonly lead: string;
  readonly title: string;
}

/**
 * A band of the landing page: its heading and lead in a narrow column, its content beside them on a wide screen.
 */
const Band = ({ anchor, children, lead, title }: BandProps): ReactElement => {
  return (
    <section aria-labelledby={anchor} className="grid gap-8 text-start lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12">
      <div className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold tracking-[-0.015em] text-balance" id={anchor}>
          {title}
        </h2>
        <p className="text-pretty text-fd-muted-foreground">{lead}</p>
      </div>
      {children}
    </section>
  );
};

/**
 * Props of {@link ReadingPathStop}: the page, its place in the path, whether it is the path's last stop and whether the
 * path is the recommended one.
 */
interface ReadingPathStopProps {
  readonly last: boolean;
  readonly page: DocsLink;
  readonly place: number;
  readonly recommended: boolean;
}

/**
 * One stop of a way through the docs, as one link: its number in a circle, its title and its description, with the
 * rail to the next stop unless it is the last. The rail is two thin lines, a guardrail; the recommended path draws its
 * stops filled and its rail in the accent.
 */
const ReadingPathStop = ({ last, page, place, recommended }: ReadingPathStopProps): ReactElement => {
  return (
    <li className="relative">
      {last ? null : (
        <span
          aria-hidden="true"
          className={`absolute top-12 -bottom-3 left-[1.6875rem] w-1.5 border-x md:top-[1.6875rem] md:-right-9 md:bottom-auto md:left-12 md:h-1.5 md:w-auto md:border-x-0 md:border-y ${recommended ? 'border-fd-primary/55' : 'border-fd-muted-foreground/30'}`}
        />
      )}
      <Link className="group flex h-full gap-4 rounded-xl p-3 text-start transition-colors outline-fd-ring hover:bg-fd-accent focus-visible:outline-2 focus-visible:outline-offset-2 md:flex-col" to={page.to}>
        <span
          aria-hidden="true"
          className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums transition-transform duration-300 ease-out group-hover:scale-110 group-focus-visible:scale-110 motion-reduce:transition-none ${recommended ? 'bg-fd-primary text-fd-primary-foreground shadow-sm' : 'border border-fd-muted-foreground/40 bg-fd-background text-fd-muted-foreground group-hover:border-fd-primary group-hover:text-fd-primary'}`}
        >
          {place}
        </span>
        <span className="flex min-w-0 flex-col gap-1 pt-1.5 md:pt-0">
          <span className="flex items-center gap-2 font-medium tracking-[-0.01em] text-fd-foreground">
            {page.title}
            <ForwardArrow />
          </span>
          <span className="text-sm text-pretty text-fd-muted-foreground">{page.description}</span>
        </span>
      </Link>
    </li>
  );
};

/**
 * Props of {@link ReadingPathBand}: the way through the docs, and whether it is the recommended one.
 */
interface ReadingPathBandProps {
  readonly path: ReadingPath;
  readonly recommended: boolean;
}

/**
 * One way through the docs as a band: its title and lead, then its pages in reading order as numbered stops on a rail,
 * across on a wide screen and down on a narrow one.
 */
const ReadingPathBand = ({ path, recommended }: ReadingPathBandProps): ReactElement => {
  return (
    <Band anchor={path.anchor} lead={path.lead} title={path.title}>
      <ol className="-m-3 grid md:auto-cols-fr md:grid-flow-col md:gap-x-6">
        {Array.map(path.pages, (page, index) => {
          return <ReadingPathStop key={page.to} last={index === path.pages.length - 1} page={page} place={index + 1} recommended={recommended} />;
        })}
      </ol>
    </Band>
  );
};

/**
 * The other main ways into the docs, as a band of ruled entries; left out when the project lists none.
 */
const MoreLinksBand = (): null | ReactElement => {
  if (!Array.isReadonlyArrayNonEmpty(moreLinks)) {
    return null;
  }

  return (
    <Band anchor="more-of-the-docs" lead="For a reader who knows what they need." title="More of the docs">
      <ul className="flex flex-col border-y">
        {Array.map(moreLinks, (link) => {
          return (
            <li className="border-b last:border-b-0" key={link.to}>
              <DocsLinkItem description={link.description} title={link.title} to={link.to} />
            </li>
          );
        })}
      </ul>
    </Band>
  );
};

/**
 * The command that installs the project, with a button that copies it, and the guide to read before running it.
 */
const InstallCommand = (): ReactElement => {
  return (
    <div className="flex w-full max-w-xl flex-col gap-2">
      <CodeBlock className="my-0 shadow-sm" title="Install">
        <Pre>
          <code className="px-4">{install.command}</code>
        </Pre>
      </CodeBlock>
      <Link className="group inline-flex items-center gap-1.5 self-start text-sm text-fd-muted-foreground transition-colors hover:text-fd-foreground" to={install.guide.to}>
        {install.guide.label}
        <ForwardArrow />
      </Link>
    </div>
  );
};

/**
 * The top of the landing page, in front of the project's backdrop: the headline, the pitch, the install command and
 * the two links into the docs. On a narrow screen the backdrop sits above the words; on a wide one, beside them.
 */
const Hero = (): ReactElement => {
  return (
    <section className="relative isolate flex flex-col gap-2 lg:min-h-[36rem] lg:justify-center">
      <div aria-hidden="true" className="pointer-events-none relative -z-10 -mx-5 h-72 sm:h-80 lg:absolute lg:inset-y-[-3rem] lg:right-[-6rem] lg:mx-0 lg:h-auto lg:w-[44rem]">
        <Backdrop />
      </div>
      <header className="flex max-w-[34rem] flex-col items-start gap-6 text-start">
        <h1 className="text-[clamp(2.5rem,7vw,4.25rem)] leading-[1] font-semibold tracking-[-0.035em] text-balance">{headline}</h1>
        <p className="max-w-[44ch] text-lg text-pretty text-fd-muted-foreground">{pitch}</p>
        <InstallCommand />
        <div className="flex flex-wrap gap-3">
          <Link className="rounded-full bg-fd-primary px-5 py-2.5 text-sm font-medium text-fd-primary-foreground transition-opacity hover:opacity-90" to={primaryAction.to}>
            {primaryAction.label}
          </Link>
          <Link className="rounded-full border bg-fd-background px-5 py-2.5 text-sm font-medium transition-colors hover:bg-fd-accent" to={DOCS_ROUTE}>
            Read the docs
          </Link>
        </div>
      </header>
    </section>
  );
};

/**
 * One reason to use the project, as an entry of a ruled list.
 */
const Highlight = ({ description, title }: DocsHighlight): ReactElement => {
  return (
    <li className="flex flex-col gap-1.5">
      <h3 className="font-medium tracking-[-0.01em]">{title}</h3>
      <p className="text-sm text-pretty text-fd-muted-foreground">{description}</p>
    </li>
  );
};

/**
 * Why to use the project: its highlights as a ruled list in two columns.
 */
const HighlightsBand = (): ReactElement => {
  return (
    <Band anchor="why-use-it" lead="What it changes for the team that adopts it." title="Why use it">
      <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
        {Array.map(highlights, (highlight) => {
          return <Highlight description={highlight.description} key={highlight.title} title={highlight.title} />;
        })}
      </ul>
    </Band>
  );
};

/**
 * The landing page of a project's sub-site: the opening over the project's backdrop, why to use it, its demo, the ways
 * through the docs as rails of stops (the first, the recommended one, set apart), and the other main paths, each a
 * band on one grid.
 */
const HomePage = (): ReactElement => {
  return (
    <HomeLayout {...LAYOUT_OPTIONS}>
      <div className="w-full flex-1 overflow-x-clip">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-5 pt-4 pb-14 sm:gap-20 sm:px-8 sm:pb-24 lg:pt-10">
          <Hero />
          <HighlightsBand />
          <Band anchor="see-it-work" lead="A call the agent should not make, and the answer it gets back." title="See it work">
            <Demo />
          </Band>
          {Array.map(paths, (path, index) => {
            return <ReadingPathBand key={path.anchor} path={path} recommended={index === 0} />;
          })}
          <MoreLinksBand />
        </div>
      </div>
    </HomeLayout>
  );
};

export default HomePage;
