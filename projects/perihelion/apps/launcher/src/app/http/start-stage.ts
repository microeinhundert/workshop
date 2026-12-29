import { Effect } from 'effect';

import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { StageControl } from '#src/features/playback/model/stage-control.ts';
import { commandOutcome } from '#src/pages/launcher-page/launcher-commands.ts';
import { StageNotInstalled } from '#src/pages/launcher-page/launcher-failures.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';

/**
 * What starts the installed Stage.
 */
const starterFrom = ({ starter }: StageInstall['Service']) => {
  return Effect.flatMap(starter, (installed) => {
    return Effect.fromOption(installed, () => {
      return StageNotInstalled.make({});
    });
  });
};

/**
 * Starts the installed Stage, the one before it where a newer one does not start. A second
 * press while one runs starts nothing and leaves a newer one ready for the next time.
 */
export const action = routes.handler(() => {
  return commandOutcome(
    Effect.gen(function* () {
      const stageInstall = yield* StageInstall;
      const stageControl = yield* StageControl;

      return yield* stageControl.start(starterFrom(stageInstall));
    }),
  );
});
