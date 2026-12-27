import { Function } from 'effect';
import type { ReactElement } from 'react';

import { PanelControls, PanelWords, ShowPlayer } from '#src/pages/launcher-page/panel-parts.tsx';
import { type LauncherScreen, ScreenLine } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * Props of {@link LeavingPanel}: the screen that has ended.
 */
interface LeavingPanelProps {
  readonly screen: LauncherScreen;
}

/**
 * The words and buttons of a screen that has ended, which fade out where they stood. Nothing in it can be pressed or
 * read out any more.
 */
export const LeavingPanel = ({ screen }: LeavingPanelProps): ReactElement => {
  const { line } = screen;

  return (
    <div aria-hidden="true" className="panel panel-leaving" inert>
      <PanelWords screen={screen} />
      <div className="panel-line" />
      <PanelControls isBusy={false} onCommand={Function.constVoid} player={ScreenLine.guards.Show(line) && <ShowPlayer isPlaying={line.isPlaying} onTurn={Function.constVoid} seconds={line.seconds} />} screen={screen} />
    </div>
  );
};
