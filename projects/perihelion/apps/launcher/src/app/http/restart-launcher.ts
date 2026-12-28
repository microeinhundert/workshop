import { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import { commandOutcome } from '#src/pages/launcher-page/launcher-commands.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';

/**
 * Has the newer Launcher that is ready take the place of this one, which quits for it and closes a Stage that runs.
 */
export const action = routes.handler(() => {
  return commandOutcome(
    LauncherUpdate.use(({ restart }) => {
      return restart;
    }),
  );
});
