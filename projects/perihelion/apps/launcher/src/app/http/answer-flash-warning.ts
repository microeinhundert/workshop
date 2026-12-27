import { formOf } from '@microeinhundert/effect-router';
import { Effect } from 'effect';

import { StageControl } from '#src/features/playback/model/stage-control.ts';
import { commandOutcome, FlashWarningForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';

/**
 * Reads whether the flashes should be softened.
 */
const readForm = formOf(FlashWarningForm);

/**
 * Answers the warning of flashing light.
 */
export const action = routes.handler((args) => {
  return commandOutcome(
    Effect.gen(function* () {
      const answer = yield* readForm(args);
      const stageControl = yield* StageControl;

      return yield* stageControl.answerFlashWarning(answer);
    }),
  );
});
