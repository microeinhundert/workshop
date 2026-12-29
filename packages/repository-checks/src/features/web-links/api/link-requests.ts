import { Duration, Effect, Function } from 'effect';
import { HttpClient } from 'effect/http';

import { linkState, type LinkState } from '#src/features/web-links/model/web-links.ts';

/**
 * How long a site may take to answer.
 */
const DEADLINE = Duration.seconds(20);

/**
 * Asks an address for its page and reads the status alone. An address that gives no answer in time, or none at all,
 * does not tell: a site that is down today is no link to repair.
 */
export const askedState = Effect.fn('askedState')(function* (url: string) {
  const httpClient = yield* HttpClient.HttpClient;

  return yield* httpClient.get(url).pipe(
    Effect.map(({ status }) => {
      return linkState(status);
    }),
    Effect.timeout(DEADLINE),
    Effect.orElseSucceed(Function.constant<LinkState>('untold')),
  );
});
