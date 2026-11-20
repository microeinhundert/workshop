import { test as base } from '@playwright/test';

/**
 * How long a state stays on screen, so a viewer of the recording can read it.
 */
const REST_MILLIS = 1200;

/**
 * What a recorded case can do besides driving the page.
 */
interface RecordedCase {
  /**
   * Holds the current state of the page on screen before the next step.
   */
  readonly rest: () => Promise<void>;
}

/**
 * Playwright's `test` for recorded cases: `rest` holds a state on screen between steps, and the final state of a
 * case rests before the recording ends.
 */
export const test = base.extend<RecordedCase>({
  rest: async ({ page }, use) => {
    /**
     * Holds the page as it is for the rest time.
     */
    const rest = async () => {
      await page.waitForTimeout(REST_MILLIS);
    };

    await use(rest);
    await rest();
  },
});
