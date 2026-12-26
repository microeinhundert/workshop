import { Effect, Option } from 'effect';

import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { StageControl } from '#src/features/playback/model/stage-control.ts';
import { commandOutcome } from '#src/pages/launcher-page/launcher-commands.ts';
import { StageNotInstalled } from '#src/pages/launcher-page/launcher-failures.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';

/**
 * Starts the installed Stage.
 */
export const action = routes.handler(() => {
  return commandOutcome(
    Effect.gen(function* () {
      const stageInstall = yield* StageInstall;
      const stageControl = yield* StageControl;
      const installed = yield* stageInstall.installed;

      if (Option.isNone(installed)) {
        return yield* StageNotInstalled.make({});
      }

      return yield* stageControl.start(installed.value.executable);
    }),
  );
});
