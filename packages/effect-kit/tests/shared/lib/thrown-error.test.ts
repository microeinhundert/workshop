import { describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Option } from 'effect';

import { thrownError } from '#src/shared/lib/thrown-error.ts';

/**
 * An error whose getter of the given property throws, so that it is an error for whoever asks and refuses to say more.
 */
const refusingToSay = (property: 'message' | 'name') => {
  return Object.defineProperty(new Error('the page is gone'), property, {
    get: () => {
      return Option.getOrThrow(Option.none<string>());
    },
  });
};

describe('The error of a thrown value', () => {
  it('is its name and message where it is an error', () => {
    assertSome(thrownError(new TypeError('no such field')), {
      message: 'no such field',
      name: 'TypeError',
    });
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

  it('is none for an error that throws for whoever reads its name or its message', () => {
    assertNone(thrownError(refusingToSay('message')));
    assertNone(thrownError(refusingToSay('name')));
  });

  it('is none for an error whose name or message is no text', () => {
    assertNone(
      thrownError(
        Object.create(Error.prototype, {
          message: {
            value: 7,
          },
        }),
      ),
    );
    assertNone(
      thrownError(
        Object.create(Error.prototype, {
          name: {
            value: undefined,
          },
        }),
      ),
    );
  });
});
