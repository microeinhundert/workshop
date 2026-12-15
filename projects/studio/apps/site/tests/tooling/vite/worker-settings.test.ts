import { assert, describe, it } from '@effect/vitest';
import { Array, Order, Record } from 'effect';

import { WORKER_SECRETS, WORKER_SETTINGS } from '#tooling/vite/worker-settings.ts';

/**
 * The names of a record, in name order.
 */
const sortedKeys = (record: { readonly [Key in string]: unknown }) => {
  return Array.sort(Record.keys(record), Order.String);
};

describe('The Worker settings of the dev server', () => {
  it('bind every setting of the Worker as a secret', () => {
    assert.deepStrictEqual(sortedKeys(WORKER_SECRETS), sortedKeys(WORKER_SETTINGS.entries));
    assert.deepStrictEqual(WORKER_SECRETS.SENTRY_ENVIRONMENT, {
      type: 'secret',
    });
  });
});
