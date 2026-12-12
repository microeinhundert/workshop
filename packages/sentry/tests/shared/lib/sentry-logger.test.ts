import { assert, describe, it } from '@effect/vitest';

import { logBodyOf } from '#src/shared/lib/sentry-logger.ts';

describe('logBodyOf', () => {
  it('joins the parts of a log, each string as it is and any other value formatted', () => {
    assert.strictEqual(
      logBodyOf([
        'cart_expired',
        3,
        {
          items: 2,
        },
      ]),
      'cart_expired 3 {"items":2}',
    );
  });
});
