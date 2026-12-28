import { assert, describe, it } from '@effect/vitest';
import { Function } from 'effect';

import { isHeld, NO_GRIP, withKey, withoutKey } from '#src/shared/ui/timeline-grip.ts';

/**
 * A key whose name is that of its place on the keyboard, as it goes down first or repeats.
 */
const keyOf = (code: string, repeat = false) => {
  return {
    code,
    key: code,
    repeat,
  };
};

describe('what holds a timeline', () => {
  it('is the last of several keys', () => {
    const one = Function.pipe(NO_GRIP, withKey(keyOf('ArrowLeft')), withKey(keyOf('Home')), withoutKey(keyOf('Home')));

    assert.isTrue(isHeld(one));
    assert.isFalse(isHeld(withoutKey(keyOf('ArrowLeft'))(one)));
  });

  it('is no key that only changes what another one does', () => {
    assert.isFalse(isHeld(withKey(keyOf('Shift'))(NO_GRIP)));
  });

  it('is still a key while one that only changes it comes up', () => {
    const held = Function.pipe(NO_GRIP, withKey(keyOf('ArrowLeft')), withoutKey(keyOf('Shift')));

    assert.isTrue(isHeld(held));
  });

  it('is nothing once a key comes up that none was held as, such as Home whose Fn came up first', () => {
    const held = Function.pipe(NO_GRIP, withKey(keyOf('Home')), withoutKey(keyOf('Fn')));

    assert.isTrue(isHeld(held));
    assert.isFalse(isHeld(withoutKey(keyOf('ArrowLeft'))(held)));
  });

  it('is the key that repeats, where the one that was held has become another by then', () => {
    const held = Function.pipe(NO_GRIP, withKey(keyOf('Home')), withKey(keyOf('Home', true)), withKey(keyOf('ArrowLeft', true)));

    assert.isTrue(isHeld(held));
    assert.isFalse(isHeld(withoutKey(keyOf('ArrowLeft'))(held)));
  });
});
