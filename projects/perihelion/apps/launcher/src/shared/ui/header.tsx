import type { ReactElement, ReactNode } from 'react';

import '#src/shared/ui/header.css';

/**
 * Props of {@link Header}: what goes on, the step on from there, and the way to a page of its own.
 */
interface HeaderProps {
  readonly link: ReactNode;
  readonly status: ReactNode;
  readonly step: ReactNode;
}

/**
 * The strip at the upper edge of the window, between the window's own buttons: at its left what goes on with the step
 * on from there, which belong together, and at its right the way to a page of its own.
 */
export const Header = ({ link, status, step }: HeaderProps): ReactElement => {
  return (
    <header className="header">
      <div className="header-state">
        {status}
        {step}
      </div>
      {link}
    </header>
  );
};
