import { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import { commandOutcome } from '#src/pages/launcher-page/launcher-commands.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';

/**
 * Restarts the Launcher for the newer one that is ready, which closes a Stage that runs.
 */
export const action = routes.handler(() => {
  return commandOutcome(
    LauncherUpdate.use(({ restart }) => {
      return restart;
    }),
  );
});
