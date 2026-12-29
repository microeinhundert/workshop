import { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import { commandOutcome } from '#src/pages/launcher-page/launcher-commands.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';

/**
 * Moves the Launcher to where it can update itself. This one quits for it and closes a Stage that runs.
 */
export const action = routes.handler(() => {
  return commandOutcome(
    LauncherUpdate.use(({ move }) => {
      return move;
    }),
  );
});
