import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { slideStep } from '#src/features/results/model/slide-keys.ts';

describe('Slide keys', () => {
  it('moves one slide back on the left arrow and one on on the right arrow', () => {
    assert.deepStrictEqual(Array.map(['ArrowLeft', 'ArrowRight'], slideStep), [Option.some(-1), Option.some(1)]);
  });

  it('leaves every other key to the browser', () => {
    assert.deepStrictEqual(Array.map(['ArrowUp', 'Enter', ' '], slideStep), [Option.none(), Option.none(), Option.none()]);
  });
});
