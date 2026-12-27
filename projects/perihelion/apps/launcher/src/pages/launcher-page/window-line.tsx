import type { ReactElement } from 'react';

import type { LauncherScreen } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * The one line of the window, which stays in its place from the first opening to the Show while the words and the
 * buttons round it change: it fills with the download, and a light wanders along it while work goes on. It is only
 * drawn here: the panel over it holds what a screen reader reads and a hand moves.
 */
export const WindowLine = ({ line, lit }: Pick<LauncherScreen, 'line' | 'lit'>): ReactElement => {
  return (
    <div aria-hidden="true" className="line" data-line={line._tag}>
      <div className="line-fill" data-part={lit} />
      <div className="line-light" />
    </div>
  );
};
