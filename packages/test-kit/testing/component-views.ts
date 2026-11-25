import { onTestFinished } from '@effect/vitest';
import { Duration, Effect, Function, Schedule } from 'effect';
import type { RemixNode } from 'remix/component';
import { render, type RenderResult } from 'remix/component/test';

/**
 * How often a test looks at the page again while it waits for the outcome of an interaction.
 */
const SETTLE_SCHEDULE = Schedule.spaced(Duration.millis(5));

/**
 * How many times a test looks again before it gives up waiting and lets its assertions report the page as it is.
 */
const SETTLE_ATTEMPTS = 200;

/**
 * How many times a test looks for an event that must not happen before it accepts that it did not: twenty looks
 * five milliseconds apart, long enough for a request a component starts on mount to reach the stubbed Worker.
 */
const QUIET_ATTEMPTS = 20;

/**
 * A component rendered into the test document.
 */
export type ComponentView = RenderResult;

/**
 * Looks at the page until the condition holds, at most the given number of times.
 */
const pollUntil = (holds: () => boolean, attempts: number) => {
  return Effect.repeat(Effect.sync(holds), {
    schedule: SETTLE_SCHEDULE,
    times: attempts,
    until: Function.identity<boolean>,
  }).pipe(Effect.asVoid);
};

/**
 * Renders a component for the rest of the test: the component is removed when the test's scope closes, also when an
 * assertion failed, so no subscription outlives its test.
 */
export const renderScoped = (node: RemixNode) => {
  return Effect.acquireRelease(
    Effect.sync(() => {
      return render(node);
    }),
    (view) => {
      return Effect.sync(() => {
        view.cleanup();
      });
    },
  );
};

/**
 * Renders a component for the rest of a synchronous test: the component is removed when the test finishes, also when
 * an assertion failed.
 */
export const renderForTest = (node: RemixNode) => {
  const view = render(node);

  onTestFinished(view.cleanup);

  return view;
};

/**
 * Waits until the page shows what the test expects, looking again shortly after each miss. Component programs run
 * on their own fibers, so their outcome reaches the page after `act` returns; after a bounded number of looks the
 * test continues and its assertions report what the page shows instead. It waits on real time, so it runs under
 * `it.live`: under the `TestClock` of `it.effect` the schedule never advances.
 */
export const settled = (shows: () => boolean) => {
  return pollUntil(shows, SETTLE_ATTEMPTS);
};

/**
 * Gives an event that must not happen, such as a request on mount, a bounded time to show itself, and stops as soon
 * as it does. This is the only waiting a test does before asserting that something did not happen: a condition that
 * already holds would let `settled` return before the unwanted event had a chance. It waits on real time, so it runs
 * under `it.live`.
 */
export const quiet = (happened: () => boolean) => {
  return pollUntil(happened, QUIET_ATTEMPTS);
};

/**
 * Performs an interaction on the page inside `act`, then waits until the page shows its outcome.
 */
export const interact = Effect.fnUntraced(function* (view: ComponentView, action: (view: ComponentView) => void, shows: (view: ComponentView) => boolean) {
  yield* Effect.promise(() => {
    return view.act(() => {
      action(view);
    });
  });

  yield* settled(() => {
    return shows(view);
  });
});

/**
 * Clicks the first element matching the selector, then waits until the page shows the click's outcome.
 */
export const click = (view: ComponentView, selector: string, shows: (view: ComponentView) => boolean) => {
  return interact(
    view,
    (current) => {
      current.$(selector)?.click();
    },
    shows,
  );
};
