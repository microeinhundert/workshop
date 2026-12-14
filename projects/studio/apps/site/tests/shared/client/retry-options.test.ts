import { assert, describe, it } from '@effect/vitest';
import { Schema } from 'effect';

import { isRetryable, retryOptions } from '#src/shared/client/retry-options.ts';

describe('Retry options', () => {
  it('queue the runs of a retry and mark the entries named from its args stale', () => {
    const options = retryOptions(
      {
        id: Schema.String,
      },
      ({ id }) => {
        return [id];
      },
    );

    assert.deepStrictEqual(
      {
        invalidates: options.invalidates({
          id: 'a',
        }),
        mode: options.mode,
      },
      {
        invalidates: ['a'],
        mode: 'queue',
      },
    );
  });

  it('retries a result no load of which is on its way', () => {
    assert.isTrue(
      isRetryable({
        waiting: false,
      }),
    );
  });

  it('retries nothing while a load of one of the results is on its way', () => {
    assert.isFalse(
      isRetryable(
        {
          waiting: false,
        },
        {
          waiting: true,
        },
      ),
    );
  });
});
