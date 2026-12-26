import { Cause, type Context, Effect, Exit, Fiber, FiberSet, Stream } from 'effect';
import { Ndjson } from 'effect/encoding';

import { reportCrash } from '#src/shared/lib/report-crash.ts';
import type { RouteHost } from '#src/shared/lib/route-run.ts';
import type { RouteSchema } from '#src/shared/model/route-schema.ts';

/**
 * The headers of a stream of JSON values, one a line, that nothing on the way may keep.
 */
const STREAM_HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Type': 'application/x-ndjson',
};

/**
 * Has the program wait for the fiber that runs a stream, and reports a crash of it, one of its finalizers included.
 * `Stream.toReadableStreamWith` keeps that fiber to itself, so the stream hands it over as its first step: a stream
 * that never came so far has nothing to wait for.
 */
const watched = (fibers: FiberSet.FiberSet) => {
  return Effect.withFiber((streaming) => {
    const ended = Effect.flatMap(Fiber.await(streaming), (exit) => {
      if (Exit.isFailure(exit) && Cause.hasDies(exit.cause)) {
        return reportCrash(exit.cause);
      }

      return Effect.void;
    });

    return FiberSet.run(fibers, Effect.uninterruptible(ended));
  });
};

/**
 * Answers a request with the values of a stream as they come, each encoded by its schema on a line of its own. The
 * stream is interrupted once the reader leaves or the program ends, which waits for it.
 */
export const streamedAnswer = <Event extends RouteSchema>(event: Event) => {
  const encoder = Ndjson.encodeSchema(event)();

  return <Services>(values: Stream.Stream<Event['Type'], never, Services>, { closing, fibers }: RouteHost<Services>, request: Request): Effect.Effect<Response, never, Services> => {
    return Effect.contextWith((services: Context.Context<Services>) => {
      const body = Stream.unwrap(Effect.as(watched(fibers), values)).pipe(
        Stream.pipeThroughChannel(encoder),
        Stream.orDie,
        Stream.toReadableStreamWith(services, {
          signal: AbortSignal.any([request.signal, closing]),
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
