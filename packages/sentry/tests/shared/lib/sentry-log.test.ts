import { assert, describe, it } from '@effect/vitest';

import { logAttribute } from '#src/shared/lib/sentry-log.ts';

describe('logAttribute', () => {
  it('keeps a string, a boolean, an integer and a double with their types', () => {
    assert.deepStrictEqual(logAttribute('/checkout'), {
      type: 'string',
      value: '/checkout',
    });
    assert.deepStrictEqual(logAttribute(true), {
      type: 'boolean',
      value: true,
    });
    assert.deepStrictEqual(logAttribute(3), {
      type: 'integer',
      value: 3,
    });
    assert.deepStrictEqual(logAttribute(0.5), {
      type: 'double',
      value: 0.5,
    });
  });

  it('turns a number that is not finite into its text', () => {
    assert.deepStrictEqual(logAttribute(Number.NaN), {
      type: 'string',
      value: 'NaN',
    });
  });

  it('turns any other value into its text', () => {
    assert.deepStrictEqual(logAttribute(['a', 'b']), {
      type: 'string',
      value: '["a","b"]',
    });
  });
});
