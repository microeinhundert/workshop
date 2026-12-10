import { Deferred, Duration, Effect, Function, Number, Ref } from 'effect';
import { TestClock } from 'effect/testing';

/**
 * A meeting point of concurrent runs.
 */
export interface MeetingPoint {
  /**
   * Waits until every party has reached the meeting point, so that they leave it together; a party still waiting after
   * the meeting point's real-time limit dies with a message saying how many arrived.
   */
  readonly meet: Effect.Effect<void>;
}

/**
 * How long a party waits for the others in real time by default: under vitest's 5 s limit of a case, so that a run that
 * ends before the meeting point fails the case with a message rather than a test timeout.
 */
const MEETING_LIMIT = Duration.seconds(4);

/**
 * A meeting point for `parties` concurrent runs ({@link MeetingPoint}), each waiting at most `within` of real time (the
 * live clock, since a case's test clock never moves on its own). It reads the live clock through the `TestClock`, so it
 * runs only under `it.effect`, which provides one.
 */
export const meetingPoint = Effect.fnUntraced(function* (parties: number, within: Duration.Duration = MEETING_LIMIT) {
  const arrived = yield* Ref.make(0);
  const everyone = yield* Deferred.make<void>();

  const arrive = Effect.flatMap(Ref.updateAndGet(arrived, Number.increment), (count) => {
    if (count < parties) {
      return Effect.void;
    }

    return Deferred.succeed(everyone, undefined);
  });

  const missed = Effect.flatMap(Ref.get(arrived), (count) => {
    return Effect.die(`${count} of ${parties} runs reached the meeting point within ${Duration.format(within)}: ${parties - count} never reached it`);
  });

  const wait = Deferred.await(everyone).pipe(
    Effect.timeoutOrElse({
      duration: within,
      orElse: Function.constant(missed),
    }),
    TestClock.withLive,
  );

  const point: MeetingPoint = {
    meet: Effect.andThen(arrive, wait),
  };

  return point;
});
