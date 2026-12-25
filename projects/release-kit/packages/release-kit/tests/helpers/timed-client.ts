import { type FetchStub, stubClient } from '@microeinhundert/test-kit';
import { Array, Clock, Effect, Ref } from 'effect';
import { HttpClient } from 'effect/http';

/**
 * An HTTP client over a scripted `fetch` that records the monotonic clock's reading at each request it sends in
 * `sentAt`, so that a case can pin the pauses between tries.
 */
export const timedClient = Effect.fnUntraced(function* (fetch: FetchStub, sentAt: Ref.Ref<readonly bigint[]>) {
  const stubbed = yield* stubClient(fetch.run);

  return HttpClient.tapRequest(stubbed, () => {
    return Effect.flatMap(Clock.monotonicTimeNanos, (reading) => {
      return Ref.update(sentAt, Array.append(reading));
    });
  });
});
