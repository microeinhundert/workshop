import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { modesBeside } from '#src/shared/model/story-modes.ts';

describe('modesBeside', () => {
  it('changes one feature at a time and leaves what the story asks for', () => {
    const features = Array.map(
      modesBeside({
        contrast: 'system',
        forcedColors: 'system',
        motion: 'reduce',
      }),
      (mode) => {
        return mode.features;
      },
    );

    assert.deepStrictEqual(features, [
      {
        contrast: 'more',
        forcedColors: 'system',
        motion: 'reduce',
      },
      {
        contrast: 'system',
        forcedColors: 'active',
        motion: 'reduce',
      },
      {
        contrast: 'system',
        forcedColors: 'system',
        motion: 'reduce',
      },
    ]);
  });
});
