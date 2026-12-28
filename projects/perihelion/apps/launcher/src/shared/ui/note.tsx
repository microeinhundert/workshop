import type { ReactElement } from 'react';

import { Lines } from '#src/shared/ui/lines.tsx';

import '#src/shared/ui/note.css';

/**
 * How a note speaks: `plain` explains and stays quiet, `alert` says that something did not work.
 */
type NoteTone = 'alert' | 'plain';

/**
 * Props of {@link Note}: what stands on each of its lines, none where there is nothing to say yet, and how it speaks.
 */
interface NoteProps {
  readonly lines: readonly string[];
  readonly tone: NoteTone;
}

/**
 * A note to the buttons of a screen. A screen reader is told where it changes, so it is there also while it says
 * nothing.
 *
 * It is made by hand, as `Status` is: the library has no part that says what changes on a page, and keeps the
 * announcer of its own parts to itself.
 */
export const Note = ({ lines, tone }: NoteProps): ReactElement => {
  return (
    <p className="note" data-tone={tone} role="status">
      <Lines lines={lines} />
    </p>
  );
};
