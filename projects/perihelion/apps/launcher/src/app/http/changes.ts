import { Effect, Stream } from 'effect';

import { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';
import { LauncherSnapshot, launcherSnapshots } from '#src/pages/launcher-page/launcher-snapshot.ts';

/**
 * Tells the Launcher that its page has answered: the page asks for its changes once it was loaded, was drawn and runs,
 * which is all a newer Launcher has to show.
 */
const tellAnswered = LauncherUpdate.use(({ pageAnswered }) => {
  return pageAnswered;
});

/**
 * The live route the page follows: everything it shows, each time a part of it changes.
 */
export const loader = routes.live(LauncherSnapshot, () => {
  return Stream.unwrap(Effect.as(tellAnswered, launcherSnapshots));
});
