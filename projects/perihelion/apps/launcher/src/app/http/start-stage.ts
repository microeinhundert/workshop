import { Effect } from 'effect';

import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { StageControl } from '#src/features/playback/model/stage-control.ts';
import { commandOutcome } from '#src/pages/launcher-page/launcher-commands.ts';
import { StageNotInstalled } from '#src/pages/launcher-page/launcher-failures.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';

/**
 * Takes the newest installed Stage.
 */
const takenFrom = ({ takeNewest }: StageInstall['Service']) => {
  return Effect.flatMap(takeNewest, (newest) => {
    return Effect.fromOption(newest, () => {
      return StageNotInstalled.make({});
    });
  });
};

/**
 * Starts the newest installed Stage. It is taken only where it starts, so that a second press, while an older one runs,
 * leaves a newer one ready for the next time.
 */
export const action = routes.handler(() => {
  return commandOutcome(
    Effect.gen(function* () {
      const stageInstall = yield* StageInstall;
      const stageControl = yield* StageControl;

      return yield* stageControl.start(takenFrom(stageInstall));
    }),
  );
});
