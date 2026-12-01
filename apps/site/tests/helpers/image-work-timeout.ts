/**
 * Time a suite of CPU-bound image work may take per case: decoding, resizing, blurring and encoding large images runs
 * several times slower under coverage and on a machine loaded by parallel runs, far past Vitest's default of five
 * seconds. No case waits on the clock, so a longer bound hides no hang.
 */
export const IMAGE_WORK_TIMEOUT = 60_000;
