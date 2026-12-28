import { formOf } from '@microeinhundert/effect-router';
import { Effect } from 'effect';

import { OpeningSetting } from '#src/features/opening/model/opening-setting.ts';
import { commandOutcome, OpeningForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';

/**
 * Reads whether the Opening plays.
 */
const readForm = formOf(OpeningForm);

/**
 * Keeps the person's choice whether the Opening plays before a Show.
 */
export const action = routes.handler((args) => {
  return commandOutcome(
    Effect.gen(function* () {
      const { isPlayed } = yield* readForm(args);
      const { choose } = yield* OpeningSetting;

      return yield* choose(isPlayed);
    }),
  );
});
