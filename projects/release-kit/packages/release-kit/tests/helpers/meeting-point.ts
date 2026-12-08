import { Deferred, Effect, Number, Ref } from 'effect';

/**
 * A meeting point of concurrent runs.
 */
export interface MeetingPoint {
  /**
   * Waits until every party has reached the meeting point, so that they leave it together.
   */
  readonly meet: Effect.Effect<void>;
}

/**
 * A meeting point for `parties` concurrent runs ({@link MeetingPoint}).
 */
export const meetingPoint = Effect.fnUntraced(function* (parties: number) {
  const arrived = yield* Ref.make(0);
  const everyone = yield* Deferred.make<void>();

  const arrive = Effect.flatMap(Ref.updateAndGet(arrived, Number.increment), (count) => {
    if (count < parties) {
      return Effect.void;
    }

    return Deferred.succeed(everyone, undefined);
  });

  const point: MeetingPoint = {
    meet: Effect.andThen(arrive, Deferred.await(everyone)),
  };

  return point;
});
