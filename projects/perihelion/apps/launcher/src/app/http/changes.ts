import { routes } from '#src/pages/launcher-page/launcher-routes.ts';
import { LauncherSnapshot, launcherSnapshots } from '#src/pages/launcher-page/launcher-snapshot.ts';

/**
 * The live route the page follows: everything it shows, each time a part of it changes.
 */
export const loader = routes.live(LauncherSnapshot, () => {
  return launcherSnapshots;
});
