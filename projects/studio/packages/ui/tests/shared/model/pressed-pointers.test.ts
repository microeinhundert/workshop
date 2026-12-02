import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';

import { moveTo, type Pointer, press, release } from '#src/shared/model/pressed-pointers.ts';

/**
 * A pointer at a place along the horizontal axis.
 */
const pointer = (id: number, x: number): Pointer => {
  return {
    id,
    point: {
      x,
      y: 0,
    },
  };
};

describe('Pressed pointers', () => {
  it('keeps pointers in the order they were pressed', () => {
    const pressed = press(press([], pointer(2, 0)), pointer(1, 10));

    assert.deepStrictEqual(pressed, [pointer(2, 0), pointer(1, 10)]);
  });

  it('keeps the place of a pointer pressed again', () => {
    const pressed = press([pointer(1, 0), pointer(2, 10)], pointer(1, 5));

    assert.deepStrictEqual(pressed, [pointer(1, 5), pointer(2, 10)]);
  });

  it('forgets a released pointer', () => {
    const pressed = release([pointer(1, 0), pointer(2, 10)], 1);

    assert.deepStrictEqual(pressed, [pointer(2, 10)]);
  });

  it('tells where a pressed pointer moved from, and where every pointer was and is', () => {
    const move = moveTo([pointer(1, 0), pointer(2, 10)], pointer(2, 20));

    assertSome(move, {
      after: [pointer(1, 0), pointer(2, 20)],
      before: [pointer(1, 0), pointer(2, 10)],
      from: pointer(2, 10).point,
    });
  });

  it('ignores the move of a pointer that is not pressed', () => {
    assertNone(moveTo([pointer(1, 0)], pointer(2, 20)));
  });
});
