import { Predicate } from 'effect';
import { CodeBlock, Pre } from 'fumadocs-ui/components/codeblock';
import type { ReactElement } from 'react';
import { Link } from 'react-router';
import { CONTRIBUTION, RELEASE } from 'virtual:docs-site';

import { isReleased } from '#src/shared/model/covered-release.ts';
import { DOCS_ROUTE } from '#src/shared/model/site-paths.ts';
import { CodeText, ForwardArrow } from '#src/shared/ui/landing-text.tsx';
import { MAIN_ACTION, OTHER_ACTION } from '#src/shared/ui/message-page.tsx';
import { SentenceText } from '#src/shared/ui/sentence-text.tsx';
import { UnreleasedNotice } from '#src/shared/ui/unreleased-notice.tsx';

/**
 * What the opening of the project's landing page shows.
 */
const { backdrop: Backdrop, backdropPlacement = 'beside', headline, install, pitch, primaryAction } = CONTRIBUTION.landing;

/**
 * The command a reader starts with, with a button that copies it, and the guide to read before running it;
 * where the package has no release to install, a notice that says so.
 */
const InstallCommand = (): ReactElement => {
  if (Predicate.isNotUndefined(RELEASE) && !isReleased(RELEASE)) {
    return <UnreleasedNotice release={RELEASE} />;
  }

  return (
    <div className="flex w-full max-w-xl flex-col gap-2">
      <CodeBlock className="my-0 shadow-sm" title={install.title}>
        <Pre className="w-full whitespace-pre-wrap">
          <code className="block! px-4">
            <CodeText text={install.command} />
          </code>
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
 * The headline of the opening.
 */
const HeroHeadline = (): ReactElement => {
  return <h1 className="text-[clamp(2.5rem,7vw,4rem)] leading-[1] font-semibold tracking-[-0.035em] text-balance">{headline}</h1>;
};

/**
 * What the project is, below the headline.
 */
const HeroPitch = (): ReactElement => {
  return (
    <p className="max-w-[60ch] text-xl text-pretty text-fd-muted-foreground">
      <SentenceText text={pitch} />
    </p>
  );
};

/**
 * The two links of the opening into the docs.
 */
const HeroActions = (): ReactElement => {
  return (
    <div className="flex flex-wrap gap-3">
      <Link className={MAIN_ACTION} to={primaryAction.to}>
        {primaryAction.label}
      </Link>
      <Link className={OTHER_ACTION} to={DOCS_ROUTE}>
        Read the docs
      </Link>
    </div>
  );
};

/**
 * The opening with the project's backdrop beside its words on a wide screen, and above them on a narrow one.
 */
const HeroBeside = (): ReactElement => {
  return (
    <section className="relative isolate flex flex-col gap-2 lg:min-h-[36rem] lg:justify-center">
      <div aria-hidden="true" className="pointer-events-none relative -z-10 -mx-5 h-72 sm:h-80 lg:absolute lg:inset-y-[-3rem] lg:right-[-6rem] lg:mx-0 lg:h-auto lg:w-[44rem]">
        <Backdrop />
      </div>
      <header className="flex max-w-[34rem] flex-col items-start gap-6 text-start">
        <HeroHeadline />
        <div className="max-w-[30rem]">
          <HeroPitch />
        </div>
        <InstallCommand />
        <HeroActions />
      </header>
    </section>
  );
};

/**
 * The opening with the project's backdrop behind its words, across the whole screen from the
 * navigation bar down: the picture has the room above, and the words stand at its foot, on a
 * wide screen the headline over what the project is and the command to start with side by
 * side. It is in the dark theme whatever the reader's, since the words stand on a picture.
 */
const HeroBehind = (): ReactElement => {
  return (
    <section className="dark relative isolate mx-[calc(50%-50vw)] -mt-4 flex flex-col justify-end bg-fd-background text-fd-foreground lg:-mt-10 lg:min-h-[min(100svh-3.5rem,72rem)]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <Backdrop />
      </div>
      <header className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-6 px-5 pt-72 pb-12 text-start sm:px-8 sm:pt-80 lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] lg:gap-x-12 lg:pt-80">
        <div className="lg:col-span-2">
          <HeroHeadline />
        </div>
        <div className="flex flex-col gap-6">
          <HeroPitch />
          <HeroActions />
        </div>
        <InstallCommand />
      </header>
    </section>
  );
};

/**
 * The top of the landing page: its words with the project's backdrop where the project places it.
 */
export const Hero = (): ReactElement => {
  if (backdropPlacement !== 'behind') {
    return <HeroBeside />;
  }

  return <HeroBehind />;
};
