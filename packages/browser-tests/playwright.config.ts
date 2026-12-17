import { CHECK_RUN } from '#src/features/check/api/specs/check-environment.ts';
import { defineBrowserTests } from '#src/features/config/lib/define-browser-tests.ts';

/**
 * The spec of `browser-tests check`, relative to this file: one test per page of the run.
 */
const CHECK_SPECS = 'src/features/check/api/specs';

/**
 * The Playwright configuration `browser-tests check` runs, with the options of its run.
 */
export default await defineBrowserTests({
  ...CHECK_RUN.options,
  specs: CHECK_SPECS,
});
