import { describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';

import { thrownError } from '#src/shared/lib/thrown-error.ts';

describe('The error of a thrown value', () => {
  it('is the value itself where it is an error', () => {
    const thrown = new TypeError('no such field');

    assertSome(thrownError(thrown), thrown);
  });

  it('is none for a value that is no error', () => {
    assertNone(thrownError('no such field'));
    assertNone(thrownError(Object.create(null)));
    assertNone(thrownError(undefined));
  });

  it('is none for a value that refuses to be looked at, instead of throwing in its turn', () => {
    const { proxy, revoke } = Proxy.revocable({}, {});

    revoke();

    assertNone(thrownError(proxy));
  });
});
