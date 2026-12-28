import { StageControl } from '#src/features/playback/model/stage-control.ts';
import { commandOutcome } from '#src/pages/launcher-page/launcher-commands.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';

/**
 * Skips the Opening, so that the Show begins.
 */
export const action = routes.handler(() => {
  return commandOutcome(
    StageControl.use(({ skipOpening }) => {
      return skipOpening;
    }),
  );
});
