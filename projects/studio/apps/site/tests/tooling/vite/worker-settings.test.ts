import { assert, describe, it } from '@effect/vitest';
import { Array, Order, Record } from 'effect';

import { WORKER_SECRETS, WORKER_SETTINGS } from '#tooling/vite/worker-settings.ts';

describe('The Worker settings of the dev server', () => {
  it('bind every setting of the Worker as a secret', () => {
    assert.deepStrictEqual(Array.sort(Record.keys(WORKER_SECRETS), Order.String), Array.sort(Record.keys(WORKER_SETTINGS.entries), Order.String));
    assert.deepStrictEqual(WORKER_SECRETS.SENTRY_ENVIRONMENT, {
      type: 'secret',
    });
  });
});
