import { waitedInTime } from '@microeinhundert/test-kit/features/browsers/lib/settled-in-time.ts';
import { Duration } from 'effect';
import type { Page } from 'playwright';

/**
 * How long React may take to hydrate a page on a loaded machine.
 */
const HYDRATED_TIMEOUT = Duration.seconds(15);

/**
 * What holds in the page once React has hydrated some of it: React puts its props on every DOM node it hydrated.
 */
export const ANY_HYDRATED_NODE = "Array.from(document.querySelectorAll('*')).some((node) => Object.keys(node).some((key) => key.startsWith('__reactProps$')))";

/**
 * What a wait for hydration may name: what it waits for, the condition in the page as source text, and how long it may
 * take.
 */
interface HydratedOptions {
  readonly awaited?: string;
  readonly ready?: string;
  readonly timeout?: Duration.Duration;
}

/**
 * Waits for React to hydrate the page, which the network going idle does not say: a click or a keystroke on a
 * server-rendered control before that is lost. A suite that interacts with a page waits with this first; `ready`
 * narrows the wait to the control it interacts with (a source string, since the test transform renames the imports of a
 * function that runs in the page). Fails naming the page when it takes longer than the timeout.
 */
export const hydrated = (page: Page, url: string, { awaited = 'the page to be hydrated by React', ready = ANY_HYDRATED_NODE, timeout = HYDRATED_TIMEOUT }: HydratedOptions = {}) => {
  return waitedInTime({
    awaited,
    page: url,
    timeout,
    wait: (remaining) => {
      return page.waitForFunction(ready, undefined, {
        timeout: remaining,
      });
    },
  });
};
