import { type Context, Effect, Stream } from 'effect';
import { Ndjson } from 'effect/encoding';

import type { RouteSchema } from '#src/shared/model/route-schema.ts';

/**
 * The headers of a stream of JSON values, one a line, that nothing on the way may keep.
 */
const STREAM_HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Type': 'application/x-ndjson',
};

/**
 * Answers a request with the values of a stream as they come, each encoded by its schema on a line of its own. The
 * stream is interrupted once the reader leaves or a signal aborts.
 */
export const streamedAnswer = <Event extends RouteSchema>(event: Event) => {
  const encoder = Ndjson.encodeSchema(event)();

  return <Services>(values: Stream.Stream<Event['Type'], never, Services>, signal: AbortSignal): Effect.Effect<Response, never, Services> => {
    return Effect.contextWith((services: Context.Context<Services>) => {
      const body = values.pipe(
        Stream.pipeThroughChannel(encoder),
        Stream.orDie,
        Stream.toReadableStreamWith(services, {
          signal,
        }),
      );

      return Effect.succeed(
        new Response(body, {
          headers: STREAM_HEADERS,
        }),
      );
    });
  };
};
