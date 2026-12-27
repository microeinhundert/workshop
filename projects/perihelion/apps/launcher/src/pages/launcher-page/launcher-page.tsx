import { useFollowed } from '@microeinhundert/effect-router/client';
import { Schema } from 'effect';
import { type ReactElement, useMemo } from 'react';
import { useLoaderData } from 'react-router';

import { routes } from '#src/pages/launcher-page/launcher-routes.ts';
import { currentSnapshot, LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { LiveLauncher } from '#src/pages/launcher-page/live-launcher.tsx';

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
 * where all of that comes from.
 */
const LauncherPage = (): ReactElement => {
  const loaded = useLoaderData<typeof loader>();

  const initial = useMemo(() => {
    return decodeSnapshot(loaded);
  }, [loaded]);

  const { isLive, latest } = useFollowed(LauncherSnapshot, '/changes', initial);

  return <LiveLauncher isLive={isLive} latest={latest} />;
};

export default LauncherPage;
