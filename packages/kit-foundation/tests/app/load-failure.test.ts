import { assert, describe, it } from '@effect/vitest';

import { loadFailureText } from '#src/app/load-failure.ts';

/**
 * A value without a prototype, which has no conversion to a text.
 */
const WITHOUT_PROTOTYPE: unknown = Object.create(null);

/**
 * An error whose own conversion to a text throws, since its message is a symbol.
 */
const UNTELLING_ERROR: unknown = Object.create(Error.prototype, {
  message: {
    value: Symbol('hidden'),
  },
});

/**
 * A value that throws for whoever looks at it.
 */
const revokedProxy = () => {
  const { proxy, revoke } = Proxy.revocable({}, {});

  revoke();

  return proxy;
};

describe('The text of what a failed load rejected with', () => {
  it.each([
    {
      name: 'an error, by its name and message',
      text: 'SyntaxError: Unexpected end of input',
      thrown: new SyntaxError('Unexpected end of input'),
    },
    {
      name: 'a text, as it is',
      text: 'no such chunk',
      thrown: 'no such chunk',
    },
    {
      name: 'an object, by what it holds, on one line',
      text: "{ chunk: { name: 'cli', parts: [ 1, 2 ] }, code: 'ENOLOAD' }",
      thrown: {
        chunk: {
          name: 'cli',
          parts: [1, 2],
        },
        code: 'ENOLOAD',
      },
    },
    {
      name: 'an object without a prototype',
      text: '[Object: null prototype] {}',
      thrown: WITHOUT_PROTOTYPE,
    },
    {
      name: 'an error whose own conversion throws, by a fixed text',
      text: 'a value that cannot be shown',
      thrown: UNTELLING_ERROR,
    },
    {
      name: 'a value that refuses to be looked at, by a fixed text',
      text: 'a value that cannot be shown',
      thrown: revokedProxy(),
    },
  ])('tells $name', ({ text, thrown }) => {
    assert.strictEqual(loadFailureText(thrown), text);
  });
});
