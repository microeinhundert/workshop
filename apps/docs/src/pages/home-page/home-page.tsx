import { Array } from 'effect';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import type { ReactElement, ReactNode } from 'react';
import { Link, type MetaDescriptor } from 'react-router';
import { CONTRIBUTION, DOCS_TITLE } from 'virtual:docs-site';

import { Hero } from '#src/pages/home-page/hero.tsx';
import type { DocsHighlight, DocsLink, ReadingPath } from '#src/shared/model/contribution.ts';
import { pageMeta } from '#src/shared/model/page-meta.ts';
import { ForwardArrow } from '#src/shared/ui/landing-text.tsx';
import { LAYOUT_OPTIONS } from '#src/shared/ui/layout-options.ts';
import { SentenceText } from '#src/shared/ui/sentence-text.tsx';

/**
 * What the project's landing page shows below its opening, and the pitch as its description.
 */
const { demo: Demo, demoBand, highlights, highlightsBand, moreLinks, paths, pitch } = CONTRIBUTION.landing;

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
 * One of the other main ways into the docs, as a cell of the directory panel: its title, its description and an
 * arrow, as one link. On hover an accent line draws across the cell's top edge.
 */
const DirectoryEntry = ({ description, title, to }: DocsLink): ReactElement => {
  return (
    <Link className="group relative flex h-full flex-col gap-2 p-5 text-start transition-colors focus-inset hover:bg-fd-accent focus-visible:rounded-2xl sm:p-6" to={to}>
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 origin-left scale-x-0 bg-fd-primary transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-x-100 motion-reduce:transition-none" />
      <span className="font-medium tracking-[-0.01em] text-balance text-fd-foreground">{title}</span>
      <span className="flex-1 text-sm text-pretty text-fd-muted-foreground">
        <SentenceText text={description} />
      </span>
      <span className="pt-3">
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
        <p className="text-pretty text-fd-muted-foreground">
          <SentenceText text={lead} />
        </p>
      </div>
      {children}
    </section>
  );
};

/**
 * Props of {@link StopTitle}: the title of the page.
 */
interface StopTitleProps {
  readonly title: string;
}

/**
 * The title of a stop with an arrow after its last word, on whose line it stays: the space between them does not break.
 */
const StopTitle = ({ title }: StopTitleProps): ReactElement => {
  return (
    <span className="font-medium tracking-[-0.01em] text-balance text-fd-foreground">
      {title}
      <span className="whitespace-nowrap">
        {'\u00A0'}
        <ForwardArrow />
      </span>
    </span>
  );
};

/**
 * Props of {@link ReadingPathStop}: the page, its place in the path, whether
 * it is the path's last stop and whether the path is the recommended one.
 */
interface ReadingPathStopProps {
  readonly last: boolean;
  readonly page: DocsLink;
  readonly place: number;
  readonly recommended: boolean;
}

/**
 * One stop of a way through the docs, as one link: its number in a circle, its title and its
 * description, with the rail to the next stop unless it is the last. The rail is two thin
 * lines, a guardrail; the recommended path draws its stops filled and its rail in the accent.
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
      <Link className="group flex h-full gap-4 rounded-xl p-3 text-start transition-colors hover:bg-fd-accent md:flex-col" to={page.to}>
        <span
          aria-hidden="true"
          className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums transition-transform duration-300 ease-out group-hover:scale-110 group-focus-visible:scale-110 motion-reduce:transition-none ${recommended ? 'bg-fd-primary text-fd-primary-foreground shadow-sm' : 'border border-fd-muted-foreground/40 bg-fd-background text-fd-muted-foreground group-hover:border-fd-primary group-hover:text-fd-primary'}`}
        >
          {place}
        </span>
        <span className="flex min-w-0 flex-col gap-1 pt-1.5 md:pt-0">
          <StopTitle title={page.title} />
          <span className="text-sm text-pretty text-fd-muted-foreground">
            <SentenceText text={page.description} />
          </span>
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
 * One way through the docs as a band: its title and lead, then its pages in reading
 * order as numbered stops on a rail, across on a wide screen and down on a narrow one.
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
 * The other main ways into the docs, as a band holding one directory panel: a cell per way in, side by side on a wide
 * screen and stacked on a narrow one; left out when the project lists none.
 */
const MoreLinksBand = (): null | ReactElement => {
  if (!Array.isReadonlyArrayNonEmpty(moreLinks)) {
    return null;
  }

  return (
    <Band anchor="more-of-the-docs" lead="When you know what you need." title="More of the docs">
      <ul className="grid divide-y overflow-hidden rounded-2xl border bg-fd-card md:grid-cols-3 md:divide-x md:divide-y-0">
        {Array.map(moreLinks, (link) => {
          return (
            <li key={link.to}>
              <DirectoryEntry description={link.description} title={link.title} to={link.to} />
            </li>
          );
        })}
      </ul>
    </Band>
  );
};

/**
 * One reason to use the project, as an entry of a ruled list.
 */
const Highlight = ({ description, title }: DocsHighlight): ReactElement => {
  return (
    <li className="flex flex-col gap-1.5">
      <h3 className="font-medium tracking-[-0.01em]">{title}</h3>
      <p className="text-sm text-pretty text-fd-muted-foreground">
        <SentenceText text={description} />
      </p>
    </li>
  );
};

/**
 * Why to use the project: its highlights as a ruled list in two columns.
 */
const HighlightsBand = (): ReactElement => {
  return (
    <Band anchor="why-use-it" lead={highlightsBand.lead} title={highlightsBand.title}>
      <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
        {Array.map(highlights, (highlight) => {
          return <Highlight description={highlight.description} key={highlight.title} title={highlight.title} />;
        })}
      </ul>
    </Band>
  );
};

/**
 * The landing page of a project's sub-site: the opening over the project's backdrop,
 * why to use it, its demo, the ways through the docs as rails of stops (the first,
 * the recommended one, set apart), and the other main paths, each a band on one grid.
 */
const HomePage = (): ReactElement => {
  return (
    <HomeLayout {...LAYOUT_OPTIONS}>
      <div className="w-full flex-1 overflow-x-clip">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-5 pt-4 pb-14 sm:gap-20 sm:px-8 sm:pb-24 lg:pt-10">
          <Hero />
          <HighlightsBand />
          <Band anchor="see-it-work" lead={demoBand.lead} title={demoBand.title}>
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
