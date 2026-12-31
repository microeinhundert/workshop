import { Function, Option } from 'effect';
import type { PropsWithChildren, ReactElement } from 'react';

import type { Freshness } from '#src/features/overview/model/freshness.ts';
import { Headline, headlineWords } from '#src/features/overview/model/headline.ts';
import { countOf } from '#src/shared/model/wording.ts';

import '#src/features/overview/ui/overview-header.css';

/**
 * Props of {@link OverviewHeader}: what it says, and the one thing to do next, where there is one.
 */
interface OverviewHeaderProps extends PropsWithChildren {
  readonly headline: Headline;
  /**
   * Whether anything waits for the owner. Only then it is yellow.
   */
  readonly isCalm: boolean;
  /**
   * How far the page can be trusted, once that is known.
   */
  readonly trust: Option.Option<Freshness>;
}

/**
 * Before anything is known there is nothing to say.
 */
const UNKNOWN: Freshness = {
  isDoubtful: false,
  text: '',
};

/**
 * The top of the page: how much waits for the owner, how old that is, and the next thing.
 */
export const OverviewHeader = ({ children, headline, isCalm, trust }: OverviewHeaderProps): ReactElement => {
  const { isDoubtful, text } = Option.getOrElse(trust, Function.constant(UNKNOWN));

  return (
    <header className="overview-header" data-calm={isCalm}>
      <div className="overview-header-content">
        <div>
          <h1 className="overview-headline" tabIndex={-1}>
            {headlineWords(headline)}
          </h1>
          {Headline.$is('Known')(headline) && <p className="overview-sentence">{countOf(headline.workingCount, 'session is', 'sessions are')} at work.</p>}
          <p className="overview-sentence overview-trust" data-doubtful={isDoubtful} role="status">
            {text}
          </p>
        </div>
        {children}
      </div>
    </header>
  );
};
