import { StageControl } from '#src/features/playback/model/stage-control.ts';
import { commandOutcome } from '#src/pages/launcher-page/launcher-commands.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';

/**
 * Closes the Stage, and answers once its process has ended.
 */
export const action = routes.handler(() => {
  return commandOutcome(
    StageControl.use(({ stop }) => {
      return stop;
    }),
  );
});
