import { assert, describe, it } from '@effect/vitest';

import { rejectionReason } from '#src/features/comparison/model/rejection-reason.ts';

describe('The reason of a rejected image', () => {
  it('is the message of an error', () => {
    assert.strictEqual(rejectionReason(new Error('Input file is missing')), 'Input file is missing');
  });

  it('is a text as it is, and what any other value holds', () => {
    assert.strictEqual(rejectionReason('no such image'), 'no such image');
    assert.strictEqual(
      rejectionReason({
        code: 'ENOENT',
      }),
      '{"code":"ENOENT"}',
    );
  });

  it('is told of a value that refuses to be looked at, and of an error whose message is no text', () => {
    const { proxy, revoke } = Proxy.revocable({}, {});

    revoke();

    const wordless: unknown = Object.create(Error.prototype, {
      message: {
        value: 7,
      },
    });

    assert.strictEqual(rejectionReason(proxy), '[inspection threw]');
    assert.strictEqual(rejectionReason(wordless), 'Error: 7');
  });
});
