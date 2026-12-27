import { useFollowed } from '@microeinhundert/effect-router/client';
import { Option, Schema } from 'effect';
import { type ReactElement, useMemo } from 'react';
import { useLoaderData } from 'react-router';

import { routes } from '#src/pages/launcher-page/launcher-routes.ts';
import { launcherScreen } from '#src/pages/launcher-page/launcher-screen.ts';
import { currentSnapshot, LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { LeavingPanel } from '#src/pages/launcher-page/leaving-panel.tsx';
import { RefusalNotice } from '#src/pages/launcher-page/refusal-notice.tsx';
import { ReportsPanel } from '#src/pages/launcher-page/reports-panel.tsx';
import { ScreenPanel } from '#src/pages/launcher-page/screen-panel.tsx';
import { litPart } from '#src/pages/launcher-page/screen-parts.ts';
import { useCommand } from '#src/pages/launcher-page/use-command.ts';
import { useLeavingScreen } from '#src/pages/launcher-page/use-leaving-screen.ts';
import { useReportsPlace } from '#src/pages/launcher-page/use-reports-place.ts';
import { StageName } from '#src/shared/ui/stage-name.tsx';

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
 * The Launcher's one page, a poster: the name with the Stage in it, and below it what is going on and what can be done.
 */
const LauncherPage = (): ReactElement => {
  const loaded = useLoaderData<typeof loader>();

  const initial = useMemo(() => {
    return decodeSnapshot(loaded);
  }, [loaded]);

  const { isLive, latest } = useFollowed(LauncherSnapshot, '/changes', initial);

  const { key } = launcherScreen(latest, {
    isStopAsked: false,
  });

  // The page's own and not a panel's, since closing the Stage takes its screen away before the answer is there.
  const commands = useCommand(key);
  const { isStopAsked, refusal } = commands;

  const screen = useMemo(() => {
    return launcherScreen(latest, {
      isStopAsked,
    });
  }, [isStopAsked, latest]);

  const leaving = useLeavingScreen(screen);
  const place = useReportsPlace(latest.reports, screen.key);

  return (
    <main data-live={isLive} data-reports={place.isOpen}>
      <StageName light={screen.light} lit={litPart(screen.progress)} />
      {Option.isSome(leaving) && <LeavingPanel key={leaving.value.key} screen={leaving.value} />}
      <ScreenPanel commands={commands} key={`shown-${screen.key}`} screen={screen} />
      <RefusalNotice refusal={refusal} screen={screen} />
      {latest.reports !== 'unavailable' && <ReportsPanel place={place} reports={latest.reports} />}
    </main>
  );
};

export default LauncherPage;
