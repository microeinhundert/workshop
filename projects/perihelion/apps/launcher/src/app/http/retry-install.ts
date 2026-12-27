import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { commandOutcome } from '#src/pages/launcher-page/launcher-commands.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';

/**
 * Begins the installation again after a failure.
 */
export const action = routes.handler(() => {
  return commandOutcome(
    StageInstall.use(({ retry }) => {
      return retry;
    }),
  );
});
