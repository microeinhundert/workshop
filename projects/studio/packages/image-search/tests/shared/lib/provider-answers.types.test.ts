import { describe, expectTypeOf, it } from '@effect/vitest';
import type { Effect } from 'effect';
import type { HttpClientResponse } from 'effect/http';

import type { StatusReaders } from '#src/shared/lib/provider-answers.ts';

/**
 * A reader of a response, as an exchange names one for a further status.
 */
type Reader = (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<string>;

/**
 * The readers an exchange may name for further statuses.
 */
type Readers = StatusReaders<string, never>;

describe('the statuses an exchange may read in its own way', () => {
  it('takes a reader for an error status', () => {
    expectTypeOf<{
      readonly 400: Reader;
      readonly 404: Reader;
    }>().toExtend<Readers>();
  });

  it('refuses a reader for the refusal to go faster, which every exchange reports the same way', () => {
    expectTypeOf<{
      readonly 404: Reader;
      readonly 429: Reader;
    }>().not.toExtend<Readers>();
  });

  it('refuses a reader for a success, which the exchange reads with `read`', () => {
    expectTypeOf<{
      readonly 200: Reader;
    }>().not.toExtend<Readers>();

    expectTypeOf<{
      readonly 304: Reader;
    }>().not.toExtend<Readers>();
  });
});
