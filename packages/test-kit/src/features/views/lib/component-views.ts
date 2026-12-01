import { Duration, Effect, Function, MutableRef, Schedule } from 'effect';

import { SettledTimedOut } from '#src/features/views/lib/component-views-failures.ts';

/**
 * How often a test looks at the page again while it waits for the outcome of an interaction.
 */
const SETTLE_SCHEDULE = Schedule.spaced(Duration.millis(5));

/**
 * How many times a test looks again after its first look before `settled` gives up and fails with `SettledTimedOut`,
 * naming what it waited for.
 */
const SETTLE_ATTEMPTS = 200;

/**
 * How many times `settled` looks at the page in all: the first look and every look again.
 */
const SETTLE_LOOKS = SETTLE_ATTEMPTS + 1;

/**
 * How many times a test looks for an event that must not happen before it accepts that it did not: twenty looks
 * five milliseconds apart, long enough for work a component starts on mount to show itself.
 */
const QUIET_ATTEMPTS = 20;

/**
 * Looks at the page until the condition holds, at most the given number of times.
 */
const pollUntil = (holds: () => boolean, attempts: number) => {
  return Effect.repeat(Effect.sync(holds), {
    schedule: SETTLE_SCHEDULE,
    times: attempts,
    until: Function.identity<boolean>,
  });
};

/**
 * Waits until the page shows what the test expects, looking again shortly after each miss. A component's commands and
 * subscriptions run on their own fibers, so their outcome reaches the page after the interaction returns; after a
 * bounded number of looks without the condition holding it fails with `SettledTimedOut`, naming the short `description`
 * of what it waited for, so a wait on something that never happened fails there and not at a later assertion. It waits
 * on the Clock, so a test drives it with `TestClock.adjust` under `it.effect` or runs it live under `it.live`.
 */
export const settled = (description: string, shows: () => boolean) => {
  return pollUntil(shows, SETTLE_ATTEMPTS).pipe(
    Effect.filterOrFail(Function.identity<boolean>, () => {
      return SettledTimedOut.make({
        attempts: SETTLE_LOOKS,
        message: `The page never showed what the test waited for after ${SETTLE_LOOKS} looks: ${description}`,
        waitedFor: description,
      });
    }),
    Effect.asVoid,
  );
};

/**
 * Gives an event that must not happen, such as a request on mount, a bounded time to show itself, and stops as soon
 * as it does. This is the only waiting a test does before asserting that something did not happen: a condition that
 * already holds would let `settled` return before the unwanted event had a chance. It waits on the Clock, so a test
 * drives it with `TestClock.adjust` or runs it live.
 */
export const quiet = (happened: () => boolean) => {
  return pollUntil(happened, QUIET_ATTEMPTS).pipe(Effect.asVoid);
};

/**
 * Records whether a condition on the page held at any moment from the call until the scope closes, looking again on
 * every change of the document. A state that lasts one transition, such as a closing style, can come and go between two
 * looks of `settled` on a busy machine; read the result once the state it leads to has settled. The document reports
 * its changes a microtask after they happen, so a state undone before that notice runs is not seen.
 */
export const heldAtAnyMoment = Effect.fnUntraced(function* (holds: () => boolean) {
  const held = MutableRef.make(holds());

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      const observer = new MutationObserver(() => {
        if (holds()) {
          MutableRef.set(held, true);
        }
      });

      observer.observe(document, {
        attributes: true,
        childList: true,
        subtree: true,
      });

      return observer;
    }),
    (observer) => {
      return Effect.sync(() => {
        observer.disconnect();
      });
    },
  );

  return () => {
    return MutableRef.get(held);
  };
});
