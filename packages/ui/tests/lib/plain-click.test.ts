import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { isPlainClick } from '#src/lib/plain-click.ts';

/**
 * A press of the main button with no modifier key held.
 */
const PLAIN = {
  altKey: false,
  button: 0,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
};

describe('Plain click', () => {
  it('takes a press of the main button without a modifier as plain', () => {
    assert.isTrue(isPlainClick(PLAIN));
  });

  it('leaves a click with a modifier key to the browser', () => {
    const modified = Array.map(['altKey', 'ctrlKey', 'metaKey', 'shiftKey'], (key) => {
      return isPlainClick({
        ...PLAIN,
        [key]: true,
      });
    });

    assert.deepStrictEqual(modified, [false, false, false, false]);
  });

  it('leaves a click of another button to the browser', () => {
    assert.isFalse(
      isPlainClick({
        ...PLAIN,
        button: 1,
      }),
    );
  });
});
