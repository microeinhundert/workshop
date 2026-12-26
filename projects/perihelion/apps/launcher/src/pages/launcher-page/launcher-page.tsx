import { useFollowed } from '@microeinhundert/effect-router/client';
import { Schema } from 'effect';
import { type ReactElement, useMemo } from 'react';
import { useLoaderData } from 'react-router';

import { routes } from '#src/pages/launcher-page/launcher-routes.ts';
import { launcherScreen } from '#src/pages/launcher-page/launcher-screen.ts';
import { currentSnapshot, LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { ScreenPanel } from '#src/pages/launcher-page/screen-panel.tsx';
import { StagePicture } from '#src/shared/ui/stage-picture.tsx';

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
 * The Launcher's one page: the Stage across the window, and below it what is going on and what can be done.
 */
const LauncherPage = (): ReactElement => {
  const loaded = useLoaderData<typeof loader>();

  const initial = useMemo(() => {
    return decodeSnapshot(loaded);
  }, [loaded]);

  const { isLive, latest } = useFollowed(LauncherSnapshot, '/changes', initial);

  const screen = useMemo(() => {
    return launcherScreen(latest);
  }, [latest]);

  return (
    <main className="relative isolate h-dvh" data-live={isLive}>
      <StagePicture lit={screen.lit} />
      <ScreenPanel key={screen.key} screen={screen} />
    </main>
  );
};

export default LauncherPage;
