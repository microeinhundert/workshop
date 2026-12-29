import type { ReactElement, ReactNode } from 'react';

import '#src/shared/ui/status.css';

/**
 * Props of {@link Status}: what goes on, and how far it is.
 */
interface StatusProps {
  readonly figure: ReactNode;
  readonly text: string;
}

/**
 * What goes on behind a page about something else, in one line. A screen reader
 * is told once each time it changes, and not each time its figure counts on.
 *
 * It is made by hand, as `Note` is: the library has no part that says what
 * changes on a page, and keeps the announcer of its own parts to itself.
 */
export const Status = ({ figure, text }: StatusProps): ReactElement => {
  return (
    <p className="status">
      <span role="status">{text}</span>
      {figure}
    </p>
  );
};
