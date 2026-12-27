import { Function } from 'effect';
import type { ReactElement } from 'react';

import { PanelControls, PanelWords, ShowPlayer } from '#src/pages/launcher-page/panel-parts.tsx';
import { type LauncherScreen, ScreenProgress } from '#src/pages/launcher-page/screen-parts.ts';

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
  const { key, progress } = screen;

  return (
    <div aria-hidden="true" className="panel panel-leaving" data-screen={key} inert>
      <PanelWords screen={screen} seconds={ScreenProgress.guards.Show(progress) ? progress.seconds : undefined} />
      <PanelControls isBusy={false} onCommand={Function.constVoid} player={ScreenProgress.guards.Show(progress) && <ShowPlayer isPlaying={progress.isPlaying} onTurn={Function.constVoid} />} screen={screen} />
    </div>
  );
};
