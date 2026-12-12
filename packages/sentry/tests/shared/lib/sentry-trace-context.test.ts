import { assert, describe, it } from '@effect/vitest';
import { Cause, Exit } from 'effect';

import { statusOf } from '#src/shared/lib/sentry-trace-context.ts';

describe('statusOf', () => {
  it('names a success ok, an interruption alone cancelled and a failure internal_error', () => {
    assert.strictEqual(statusOf(Exit.void), 'ok');
    assert.strictEqual(statusOf(Cause.interrupt().pipe(Exit.failCause)), 'cancelled');
    assert.strictEqual(statusOf(Exit.fail('declined')), 'internal_error');
  });
});
