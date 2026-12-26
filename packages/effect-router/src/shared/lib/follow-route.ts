import { Duration, Effect, Schedule, Stream } from 'effect';
import { Ndjson } from 'effect/encoding';
import { HttpClient } from 'effect/http';

import type { RouteSchema } from '#src/shared/model/route-schema.ts';

/**
 * How soon a live route that ended or broke off is asked again.
 */
const ASKED_AGAIN = Schedule.spaced(Duration.seconds(1));

/**
 * What a follower of a live route does with it.
 */
interface RouteFollower<Event> {
  /**
   * Called each time the route ends or cannot be read, before it is asked again.
   */
  readonly onLost: () => void;
  readonly onValue: (value: Event) => void;
}

/**
 * The values a live route sends, from one request to its end.
 */
const valuesOf = Effect.fnUntraced(function* <Event extends RouteSchema>(event: Event, url: string) {
  const httpClient = yield* HttpClient.HttpClient;
  const response = yield* HttpClient.filterStatusOk(httpClient).get(url);

  return response.stream.pipe(Stream.pipeThroughChannel(Ndjson.decodeSchema(event)()));
}, Stream.unwrap);

/**
 * Follows a live route for as long as it runs: hands on each value, and asks the route again a second after it ended or
 * broke off.
 */
export const followRoute = <Event extends RouteSchema>(event: Event, url: string, { onLost, onValue }: RouteFollower<Event['Type']>): Effect.Effect<void, never, HttpClient.HttpClient> => {
  return valuesOf(event, url).pipe(
    Stream.runForEach((value) => {
      return Effect.sync(() => {
        onValue(value);
      });
    }),
    Effect.ignore,
    Effect.andThen(Effect.sync(onLost)),
    Effect.repeat(ASKED_AGAIN),
    Effect.asVoid,
  );
};
