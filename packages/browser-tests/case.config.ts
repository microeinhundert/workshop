import { defineBrowserTests } from '#src/features/config/lib/define-browser-tests.ts';
import { CASE_OPTIONS } from '#src/features/run/api/specs/case-environment.ts';

/**
 * The Playwright configuration `browser-tests run` runs each spec of a case under, with the options of its run.
 */
export default await defineBrowserTests(CASE_OPTIONS);
