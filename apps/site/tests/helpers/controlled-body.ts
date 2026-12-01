import { Effect, Option, Queue, Stream } from 'effect';

/**
 * A response body whose chunks the test hands out one by one: each read of it tells the test (`pulled`), and the body
 * stays still until the test sends the next chunk (`send`) or ends it (`end`).
 */
export interface ControlledBody {
  readonly body: ReadableStream<Uint8Array>;
  readonly end: Effect.Effect<void>;
  readonly pulled: Queue.Queue<void>;
  readonly send: (chunk: Uint8Array) => Effect.Effect<void>;
}

/**
 * The next chunk of a body, or its end.
 */
type Chunk = Option.Option<Uint8Array>;

/**
 * A body read on demand only (no chunk is pulled ahead), whose every read tells `pulled` and waits for `chunks`, up to
 * the end marker. Cancelling the body stops the stream, so no read stays parked in `chunks`.
 */
const bodyOver = Effect.fnUntraced(function* (pulled: Queue.Queue<void>, chunks: Queue.Queue<Chunk>) {
  const services = yield* Effect.context();

  const read = Queue.offer(pulled, undefined).pipe(Effect.andThen(Queue.take(chunks)));

  return read.pipe(
    Stream.fromEffectRepeat,
    Stream.takeWhile(Option.isSome),
    Stream.flatMap((next) => {
      return next.pipe(Option.toArray, Stream.fromIterable);
    }),
    Stream.toReadableStreamWith(services, {
      strategy: {
        highWaterMark: 0,
      },
    }),
  );
});

/**
 * A controlled body with nothing sent yet.
 */
export const controlledBody = Effect.fnUntraced(function* () {
  const pulled = yield* Queue.unbounded<void>();
  const chunks = yield* Queue.unbounded<Chunk>();
  const body = yield* bodyOver(pulled, chunks);

  const controlled: ControlledBody = {
    body,
    end: Queue.offer(chunks, Option.none()).pipe(Effect.asVoid),
    pulled,
    send: (chunk) => {
      return Queue.offer(chunks, Option.some(chunk)).pipe(Effect.asVoid);
    },
  };

  return controlled;
});
