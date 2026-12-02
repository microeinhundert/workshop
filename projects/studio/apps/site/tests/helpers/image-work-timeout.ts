import { UNDER_COVERAGE } from '#tests/helpers/test-run.ts';

/**
 * How long a case of image work may take without coverage.
 */
const PLAIN_TIMEOUT = 60_000;

/**
 * How many times longer a case of image work may take under coverage than without it.
 */
const COVERAGE_SCALE = 4;

/**
 * The time a case of image work may take in this run: longer in the run of `npm run test:coverage`.
 */
const timeoutOfRun = () => {
  if (!UNDER_COVERAGE) {
    return PLAIN_TIMEOUT;
  }

  return PLAIN_TIMEOUT * COVERAGE_SCALE;
};

/**
 * Time a suite of CPU-bound image work may take per case: decoding, resizing, blurring and encoding large images runs
 * slower under coverage and several times slower on a machine loaded by parallel runs, far past Vitest's default of five
 * seconds, so the bound grows by `COVERAGE_SCALE` under coverage. No case waits on a fixed sleep, and a case that asserts promptness bounds its own wait below the code
 * timeout it must not reach, so a longer bound hides no hang.
 */
export const IMAGE_WORK_TIMEOUT = timeoutOfRun();
