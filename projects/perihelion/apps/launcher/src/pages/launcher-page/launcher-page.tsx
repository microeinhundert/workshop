import { useFollowed } from '@microeinhundert/effect-router/client';
import { Option, Schema } from 'effect';
import { type ReactElement, useMemo } from 'react';
import { useLoaderData } from 'react-router';

import { routes } from '#src/pages/launcher-page/launcher-routes.ts';
import { launcherScreen } from '#src/pages/launcher-page/launcher-screen.ts';
import { currentSnapshot, LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { LeavingPanel } from '#src/pages/launcher-page/leaving-panel.tsx';
import { ScreenPanel } from '#src/pages/launcher-page/screen-panel.tsx';
import { useLeavingScreen } from '#src/pages/launcher-page/use-leaving-screen.ts';
import { WindowLine } from '#src/pages/launcher-page/window-line.tsx';
import { StagePicture } from '#src/shared/ui/stage-picture.tsx';
import { WindowName } from '#src/shared/ui/window-name.tsx';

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

  const leaving = useLeavingScreen(screen);

  return (
    <main data-live={isLive}>
      <StagePicture light={screen.light} lit={screen.lit} />
      <WindowName />
      <WindowLine line={screen.line} lit={screen.lit} />
      {Option.isSome(leaving) && <LeavingPanel key={leaving.value.key} screen={leaving.value} />}
      <ScreenPanel key={`shown-${screen.key}`} screen={screen} />
    </main>
  );
};

export default LauncherPage;
