import type { FetchStub } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array } from 'effect';

/**
 * How many rounds of an outage and a silence {@link answerOutagesAlternating} scripts: more than a retry budget of five
 * tries can spend, and as many as a retry nested in a repeat would.
 */
const ROUNDS = 13;

/**
 * Scripts a platform that answers 503 and then not at all, in turn, for the next requests: an outage that a retry of
 * responses nested in a retry of failures would try up to 25 times, while one budget gives up after five.
 */
export const answerOutagesAlternating = (fetch: FetchStub) => {
  Array.forEach(Array.range(1, ROUNDS), () => {
    answerNext(fetch, () => {
      return Promise.resolve(
        Response.json(
          {
            message: 'Service Unavailable',
          },
          {
            status: 503,
          },
        ),
      );
    });

    answerNext(fetch, () => {
      return Promise.withResolvers<Response>().promise;
    });
  });
};
