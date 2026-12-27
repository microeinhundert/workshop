import type { ReactElement, ReactNode } from 'react';

import '#src/shared/ui/header.css';

/**
 * Props of {@link Header}: what goes on, the step on from there, what holds on every screen, and the way to a page of
 * its own.
 */
interface HeaderProps {
  readonly link: ReactNode;
  readonly notice: ReactNode;
  readonly status: ReactNode;
  readonly step: ReactNode;
}

/**
 * The strip at the upper edge of the window, between the window's own buttons: at its left what goes on with the step
 * on from there, which belong together, and at its right what holds on every screen, beside the way to a page of its
 * own. The place of that way is kept while it is not there, so that what holds on every screen never moves.
 */
export const Header = ({ link, notice, status, step }: HeaderProps): ReactElement => {
  return (
    <header className="header">
      <div className="header-state">
        {status}
        {step}
      </div>
      <div className="header-end">
        {notice}
        <div className="header-link">{link}</div>
      </div>
    </header>
  );
};
