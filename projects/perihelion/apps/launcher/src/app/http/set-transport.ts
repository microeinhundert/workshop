import { formOf } from '@microeinhundert/effect-router';
import { Effect } from 'effect';

import { StageControl } from '#src/features/playback/model/stage-control.ts';
import { commandOutcome, TransportForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';

/**
 * Reads where the Show should stand and whether it should play.
 */
const readForm = formOf(TransportForm);

/**
 * Plays, pauses or seeks the Show.
 */
export const action = routes.handler((args) => {
  return commandOutcome(
    Effect.gen(function* () {
      const transport = yield* readForm(args);
      const stageControl = yield* StageControl;

      return yield* stageControl.setTransport(transport);
    }),
  );
});
