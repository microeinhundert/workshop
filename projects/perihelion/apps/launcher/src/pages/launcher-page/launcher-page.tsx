import { useFollowed } from '@microeinhundert/effect-router/client';
import { Schema } from 'effect';
import { type ReactElement, useMemo } from 'react';
import { useLoaderData } from 'react-router';

import { LauncherFrame } from '#src/pages/launcher-page/launcher-frame.tsx';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';
import { currentSnapshot, LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { useLauncher } from '#src/pages/launcher-page/use-launcher.ts';
import { useLeavingScreen } from '#src/pages/launcher-page/use-leaving-screen.ts';
import { useScreenFocus } from '#src/pages/launcher-page/use-screen-focus.ts';

/**
 * Reads what the page was rendered with.
 */
const decodeSnapshot = Schema.decodeSync(LauncherSnapshot);

/**
 * Reads what the page shows first, so its first picture is already the right one.
 */
export const loader = routes.handler(() => {
  return currentSnapshot;
});

/**
 * The Launcher's one page: what the Launcher says, followed from then on, and the window that shows it. It alone knows
 * where all of that comes from; everything below it is made from plain values.
 */
const LauncherPage = (): ReactElement => {
  const loaded = useLoaderData<typeof loader>();

  const initial = useMemo(() => {
    return decodeSnapshot(loaded);
  }, [loaded]);

  const { isLive, latest } = useFollowed(LauncherSnapshot, '/changes', initial);
  const { hands, openReports, view } = useLauncher(latest);
  const leaving = useLeavingScreen(view.screen);
  const { linkRef, titleRef } = useScreenFocus(view);

  // The warning of flashing light is true whatever the Stage does by now, and stays as it is.
  const isCurrent = isLive || view.screen.key === 'flash-warning';

  return <LauncherFrame currency={isCurrent ? 'current' : 'outdated'} hands={hands} leaving={leaving} linkRef={linkRef} onReports={openReports} titleRef={titleRef} view={view} />;
};

export default LauncherPage;
