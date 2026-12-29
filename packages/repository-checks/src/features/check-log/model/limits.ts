/**
 * Vitest's words for a test or a hook that ran into its limit, with what it waited for where Vitest knows.
 */
const VITEST_LIMIT = /^(?:\w*TimeoutError: )?(?:Test|Hook) timed out in \d+ms(?: while waiting for .+?)?\.?$/u;

/**
 * The words of the waits the repository's tests share (`runBoundedProcess`, `settledInTime`,
 * `inRealTime`), once they gave up, and Playwright's for an element or a page. Each is named:
 * a time in another error can as well be what a test on a clock of its own asks about.
 */
const CODE_LIMIT = /^(?:ProcessUnfinished: |WaitTimedOut: |TimeoutError: .*Timeout \d+ms exceeded|(?:Unknown )?Error: .+ did not end within .+ of real time$)/u;

/**
 * Whether an error is Vitest's own limit.
 */
export const isVitestLimit = (reason: string) => {
  return VITEST_LIMIT.test(reason);
};

/**
 * Whether an error is a wait of the repository's code that gave up.
 */
export const isCodeLimit = (reason: string) => {
  return CODE_LIMIT.test(reason);
};
