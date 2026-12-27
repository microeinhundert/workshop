import { Cause, Duration, Effect, Match, Schedule, type Schema, Stream } from 'effect';
import { Ndjson } from 'effect/encoding';
import { HttpClient, type HttpClientError } from 'effect/http';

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
   * Called each time the route ends or cannot be read, before it is asked again, and once the follower is interrupted.
   */
  readonly onLost: () => void;
  readonly onValue: (value: Event) => void;
}

/**
 * Why a live route could not be read.
 */
type RouteUnread = HttpClientError.HttpClientError | Ndjson.NdjsonError | Schema.SchemaError;

/**
 * The values a live route sends, from one request to its end.
 */
const valuesOf = Effect.fnUntraced(function* <Event extends RouteSchema>(event: Event, url: string) {
  const httpClient = yield* HttpClient.HttpClient;
  const response = yield* HttpClient.filterStatusOk(httpClient).get(url);

  return response.stream.pipe(Stream.pipeThroughChannel(Ndjson.decodeSchema(event)()));
}, Stream.unwrap);

/**
 * Logs that a live route sent what the page cannot read, without what it sent: the page and the program that serves it
 * do not fit together.
 */
const logUnreadable = ({ _tag }: Ndjson.NdjsonError | Schema.SchemaError) => {
  return Effect.logWarning('live_route_unreadable').pipe(
    Effect.annotateLogs({
      reason: _tag,
    }),
  );
};

/**
 * Logs why a live route could not be read. One that does not answer is what happens while its program restarts.
 */
const logUnread = Match.type<RouteUnread>().pipe(
  Match.tagsExhaustive({
    HttpClientError: ({ reason }) => {
      return Effect.logDebug('live_route_unreachable').pipe(
        Effect.annotateLogs({
          reason: reason._tag,
        }),
      );
    },
    NdjsonError: logUnreadable,
    SchemaError: logUnreadable,
  }),
);

/**
 * Logs a crash of the follower: a page has no error reporter.
 */
const logCrash = (cause: Cause.Cause<RouteUnread>) => {
  return Effect.logError('live_route_follower_crashed').pipe(
    Effect.annotateLogs({
      cause: Cause.pretty(cause),
    }),
  );
};

/**
 * Follows a live route for as long as it runs: hands on each value, and asks the route again a second after it ended,
 * broke off or crashed the follower.
 */
export const followRoute = <Event extends RouteSchema>(event: Event, url: string, { onLost, onValue }: RouteFollower<Event['Type']>): Effect.Effect<void, never, HttpClient.HttpClient> => {
  const read = Stream.runForEach(valuesOf(event, url), (value) => {
    return Effect.sync(() => {
      onValue(value);
    });
  });

  const told = Effect.sync(onLost).pipe(Effect.tapCause(logCrash), Effect.exit);

  // However the reading ends, the page is told. The end of the mask then ends a follower that was interrupted, which
  // would otherwise take that for one more loss and go on for a page that left.
  const followedOnce = Effect.uninterruptibleMask((restore) => {
    return restore(read).pipe(Effect.tapError(logUnread), Effect.tapCauseIf(Cause.hasDies, logCrash), Effect.exit, Effect.andThen(told));
  });

  return followedOnce.pipe(Effect.repeat(ASKED_AGAIN), Effect.asVoid);
};
