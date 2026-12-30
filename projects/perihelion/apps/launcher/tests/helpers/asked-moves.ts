import { inRealTime } from '@microeinhundert/test-kit';
import { Duration, Effect, Equal, MutableRef, Number, pipe, type Predicate, Schedule, String } from 'effect';
import type { Page, Request } from 'playwright';

/**
 * How long the page or its Stage may take to do what a test waits for, on a loaded machine.
 */
export const WAIT_LIMIT = Duration.seconds(20);

/**
 * How long a test waits between two looks at what it waits for.
 */
const POLL = Duration.millis(50);

/**
 * How long a request that should not come is waited for.
 */
const SILENCE = Duration.millis(800);

/**
 * What a page asks its Stage in order to move the Show.
 */
export interface AskedMoves {
  /**
   * How often the page asked since this was last read.
   */
  readonly asked: Effect.Effect<number>;
  /**
   * How many of all it asked still wait for their answer.
   */
  readonly unanswered: Effect.Effect<number>;
}

/**
 * Whether the page asks the Stage to move the Show.
 */
const isMove = (request: Request): boolean => {
  return pipe(request.url(), String.includes('/show/transport'));
};

/**
 * Counts from now on how often the page asks the Stage to move the Show.
 */
export const askedMovesOf = (page: Page): AskedMoves => {
  const count = MutableRef.make(0);
  const underWay = MutableRef.make(0);

  /**
   * Takes a request off those under way, answered or not.
   */
  const ended = (request: Request) => {
    if (isMove(request)) {
      MutableRef.decrement(underWay);
    }
  };

  page.on('request', (request) => {
    if (isMove(request)) {
      MutableRef.increment(count);
      MutableRef.increment(underWay);
    }
  });
  page.on('requestfinished', ended);
  page.on('requestfailed', ended);

  return {
    asked: Effect.sync(() => {
      return MutableRef.getAndSet(count, 0);
    }),
    unanswered: Effect.sync(() => {
      return MutableRef.get(underWay);
    }),
  };
};

/**
 * Looks at a number again and again until it is as it should be: gives what it then is.
 */
export const waitedFor = (what: string, look: Effect.Effect<number>, until: Predicate.Predicate<number>) => {
  return look.pipe(
    Effect.repeat({
      schedule: Schedule.spaced(POLL),
      until,
    }),
    inRealTime(what, WAIT_LIMIT),
  );
};

/**
 * How often the Stage is asked while nothing should ask it.
 */
export const askedInSilence = ({ asked }: AskedMoves) => {
  return Effect.delay(asked, SILENCE);
};

/**
 * Waits until the Stage is asked, which the page puts off while it waits for the answer to
 * the command before: gives how often it is, up to a silence after the last answer.
 */
export const askedAtLast = Effect.fnUntraced(function* (moves: AskedMoves) {
  const first = yield* waitedFor('the Stage being asked', moves.asked, Number.isGreaterThan(0));

  yield* waitedFor('the Stage answering', moves.unanswered, Equal.equals(0));

  const more = yield* askedInSilence(moves);

  return first + more;
});
