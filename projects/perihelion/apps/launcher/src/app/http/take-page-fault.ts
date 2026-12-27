import { formOf } from '@microeinhundert/effect-router';
import { Effect } from 'effect';

import { PageFault } from '#src/features/reports/model/page-fault.ts';
import { Reports } from '#src/features/reports/model/reports.ts';
import { routes } from '#src/pages/launcher-page/launcher-routes.ts';

/**
 * Reads an error of the page.
 */
const readForm = formOf(PageFault);

/**
 * Takes an error of the page, which has no network of its own to report it over.
 */
export const action = routes.handler((args) => {
  return Effect.gen(function* () {
    const fault = yield* readForm(args);
    const { reportPageFault } = yield* Reports;

    yield* reportPageFault(fault);

    return null;
  });
});
