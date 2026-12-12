import { type FetchStub, stubClient } from '@microeinhundert/test-kit';
import { Array, Clock, Effect, Ref } from 'effect';
import { HttpClient } from 'effect/http';

/**
 * An HTTP client over a scripted `fetch` that records the clock's time (in milliseconds) of each request it sends in
 * `sentAt`, so that a case can pin the pauses between tries.
 */
export const timedClient = Effect.fnUntraced(function* (fetch: FetchStub, sentAt: Ref.Ref<readonly number[]>) {
  const stubbed = yield* stubClient(fetch.run);

  return HttpClient.tapRequest(stubbed, () => {
    return Effect.flatMap(Clock.currentTimeMillis, (time) => {
      return Ref.update(sentAt, Array.append(time));
    });
  });
});
