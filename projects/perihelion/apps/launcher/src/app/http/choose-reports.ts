import { formOf } from '@microeinhundert/effect-router';
import { Effect } from 'effect';

import { Reports } from '#src/features/reports/model/reports.ts';
import { commandOutcome, ReportsForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';

/**
 * Reads whether reports are sent.
 */
const readForm = formOf(ReportsForm);

/**
 * Keeps the person's choice whether the Launcher and the Stage report what goes wrong.
 */
export const action = routes.handler((args) => {
  return commandOutcome(
    Effect.gen(function* () {
      const { areSent } = yield* readForm(args);
      const { choose } = yield* Reports;

      return yield* choose(areSent);
    }),
  );
});
