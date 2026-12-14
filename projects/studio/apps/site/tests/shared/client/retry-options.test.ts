import { assert, describe, it } from '@effect/vitest';

import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { isRetryable, retryOptions } from '#src/shared/client/retry-options.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

/**
 * The result whose details a retry loads again.
 */
const ADDRESS = generationRef('draft', 'result');

describe('Retry options', () => {
  it('queue the runs of a retry and mark the entries named from its args stale', () => {
    const options = retryOptions(GenerationRefSchema, (address) => {
      return [ResultInfo.entry(address)];
    });

    assert.deepStrictEqual(
      {
        invalidates: options.invalidates(ADDRESS),
        mode: options.mode,
      },
      {
        invalidates: [ResultInfo.entry(ADDRESS)],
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
