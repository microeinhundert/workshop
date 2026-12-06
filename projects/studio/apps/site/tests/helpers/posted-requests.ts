import { Array, Effect, Function, MutableRef, Option, Schema } from 'effect';

/**
 * A request a widget posted to its host: its id, its method and its parameters.
 */
const PostedRequestSchema = Schema.Struct({
  id: Schema.Int,
  method: Schema.String,
  params: Schema.Json,
});

/**
 * A request a widget posted to its host.
 */
type PostedRequest = typeof PostedRequestSchema.Type;

/**
 * Decodes a message as a request with an id.
 */
const decodeRequest = Schema.decodeUnknownOption(PostedRequestSchema);

/**
 * Records every request with an id a message event carries into the list.
 */
const recordingRequestsInto = (posted: MutableRef.MutableRef<readonly PostedRequest[]>) => {
  return (event: MessageEvent) => {
    Option.match(decodeRequest(event.data), {
      onNone: Function.constVoid,
      onSome: (request) => {
        MutableRef.update(posted, Array.append(request));
      },
    });
  };
};

/**
 * The requests with an id posted to the test window, in order, which is where a widget's requests to its parent land
 * in the test document, since the window is its own parent there; listens until the test's scope closes.
 */
export const postedRequests = Effect.gen(function* () {
  const posted = MutableRef.make<readonly PostedRequest[]>([]);
  const listener = recordingRequestsInto(posted);

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      globalThis.addEventListener('message', listener);
    }),
    () => {
      return Effect.sync(() => {
        globalThis.removeEventListener('message', listener);
      });
    },
  );

  return posted;
});
