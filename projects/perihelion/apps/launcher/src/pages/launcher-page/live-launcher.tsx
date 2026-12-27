import type { ReactElement } from 'react';

import { LauncherFrame } from '#src/pages/launcher-page/launcher-frame.tsx';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { useLauncher } from '#src/pages/launcher-page/use-launcher.ts';
import { useLeavingScreen } from '#src/pages/launcher-page/use-leaving-screen.ts';
import { useScreenFocus } from '#src/pages/launcher-page/use-screen-focus.ts';

/**
 * Props of {@link LiveLauncher}: what the Launcher last said, and whether it still says so.
 */
interface LiveLauncherProps {
  readonly isLive: boolean;
  readonly latest: LauncherSnapshot;
}

/**
 * The window of the Launcher as a person works it, wherever what it shows comes from: its buttons send their commands,
 * and its screens come and go.
 */
export const LiveLauncher = ({ isLive, latest }: LiveLauncherProps): ReactElement => {
  const { hands, openReports, view } = useLauncher(latest);
  const leaving = useLeavingScreen(view.screen);
  const { linkRef, titleRef } = useScreenFocus(view);

  // The warning of flashing light is true whatever the Stage does by now, and stays as it is.
  const isCurrent = isLive || view.screen.key === 'flash-warning';

  return <LauncherFrame currency={isCurrent ? 'current' : 'outdated'} hands={hands} leaving={leaving} linkRef={linkRef} onReports={openReports} titleRef={titleRef} view={view} />;
};
