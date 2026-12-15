import { Duration, Effect, Fiber, Queue } from 'effect';
import { TestClock } from 'effect/testing';

/**
 * How long, on the real clock, a wait of a test lasts before it gives up: well within a test's own timeout, so a
 * missing event fails the test by an assertion on the wait's `None` rather than by the timeout of the whole test.
 */
const WAIT_LIMIT = Duration.seconds(5);

/**
 * Takes `count` entries from the queue and gives them in `Some`, or `None` when they do not all arrive within `limit`.
 *
 * Live clock: the entries come from work that runs on real I/O (a port's promise), which the test clock never
 * advances, so only real time bounds the wait; a test asserts `Some` and fails by that assertion, not by its timeout.
 */
export const takenWithin = <Value>(queue: Queue.Dequeue<Value>, count: number, limit: Duration.Duration = WAIT_LIMIT) => {
  return Queue.takeN(queue, count).pipe(Effect.timeoutOption(limit), TestClock.withLive);
};

/**
 * Waits for the fiber to end and gives its exit in `Some`, or `None` when it has not ended within `limit`.
 *
 * Live clock: the fiber's last steps run on real I/O (a port's promise), which the test clock never advances, so only
 * real time bounds the wait; a test asserts `Some` and fails by that assertion, not by its timeout.
 */
export const endedWithin = <Value, Failure>(fiber: Fiber.Fiber<Value, Failure>, limit: Duration.Duration = WAIT_LIMIT) => {
  return Fiber.await(fiber).pipe(Effect.timeoutOption(limit), TestClock.withLive);
};
