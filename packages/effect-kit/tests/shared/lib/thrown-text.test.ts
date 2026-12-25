import { assert, describe, it } from '@effect/vitest';
import { Function } from 'effect';

import { thrownText } from '#src/shared/lib/thrown-text.ts';

describe('The text of a thrown value', () => {
  it.each([
    {
      name: 'an error, by its name and message',
      text: 'TypeError: no such field',
      thrown: new TypeError('no such field'),
    },
    {
      name: 'an error with a cause, which the failure holds, by its name and message alone',
      text: 'Error: the page is gone',
      thrown: new Error('the page is gone', {
        cause: new Error('the socket closed'),
      }),
    },
    {
      name: 'a text, as it is',
      text: 'no "such" page',
      thrown: 'no "such" page',
    },
    {
      name: 'an object, by what it holds',
      text: '{"code":"ENOENT","path":"/tmp"}',
      thrown: {
        code: 'ENOENT',
        path: '/tmp',
      },
    },
    {
      name: 'a list',
      text: '["a",1]',
      thrown: ['a', 1],
    },
    {
      name: 'nothing',
      text: 'undefined',
      thrown: undefined,
    },
  ])('tells $name', ({ text, thrown }) => {
    assert.strictEqual(thrownText(thrown), text);
  });

  it('tells an object without a prototype, which has no conversion to a text', () => {
    assert.strictEqual(
      thrownText(
        Object.create(null, {
          code: {
            value: 7,
          },
        }),
      ),
      '{"code":7}',
    );
  });

  it('tells an error whose own conversion throws, instead of throwing in its turn', () => {
    const untold: unknown = Object.create(Error.prototype, {
      message: {
        value: Symbol('hidden'),
      },
    });

    assert.strictEqual(thrownText(untold), '[toString threw]');
  });

  it('tells an error whose own conversion gives no text, as Effect formats it', () => {
    const numbered: unknown = Object.create(Error.prototype, {
      toString: {
        value: Function.constant(7),
      },
    });

    assert.strictEqual(thrownText(numbered), '7');
  });

  it('tells a value that refuses to be looked at, instead of throwing in its turn', () => {
    const { proxy, revoke } = Proxy.revocable({}, {});

    revoke();

    assert.strictEqual(thrownText(proxy), '[inspection threw]');
  });
});
