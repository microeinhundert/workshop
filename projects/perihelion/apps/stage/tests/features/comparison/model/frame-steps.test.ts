import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { frameBrightness, type FrameStep, sequenceChange } from '#src/features/comparison/model/frame-steps.ts';

/**
 * The size of the frames measured, one region the whole of each.
 */
const FRAMES = {
  grid: 1,
  height: 2,
  width: 2,
};

/**
 * A value of the whole frame and of its one region alike.
 */
const everywhere = (value: number) => {
  return {
    regions: [value],
    whole: value,
  };
};

/**
 * The step to a frame's file: the change of every channel from the frame before, and the brightness it leads to.
 */
const stepTo = (file: string, change: number, brightness: number): FrameStep => {
  return {
    brightness: everywhere(brightness),
    change: everywhere(change),
    file,
  };
};

describe('Frame steps', () => {
  it('frameBrightness gives the mean of every channel over the frame and over each region of the grid, row by row from the top left', () => {
    const pixels = Uint8Array.from(
      Array.flatMap([10, 20, 30, 60], (grey) => {
        return Array.replicate(grey, 3);
      }),
    );

    const brightness = frameBrightness(
      {
        height: 2,
        pixels,
        width: 2,
      },
      2,
    );

    assert.deepStrictEqual(brightness, {
      regions: [10, 20, 30, 60],
      whole: 30,
    });
  });

  it('frameBrightness weighs regions of unequal size by their pixels in the whole', () => {
    const brightness = frameBrightness(
      {
        height: 1,
        pixels: Uint8Array.of(0, 0, 0, 30, 30, 30, 60, 60, 60),
        width: 3,
      },
      2,
    );

    assert.deepStrictEqual(brightness, {
      regions: [0, 0, 0, 45],
      whole: 30,
    });
  });

  it('sequenceChange gives the mean and the largest change from frame to frame, the frame the largest leads to, and what the brightness lies between and moves by at most at once', () => {
    const report = sequenceChange(
      {
        ...FRAMES,
        brightness: everywhere(100),
      },
      [stepTo('MovieFrame00001.png', 2, 101), stepTo('MovieFrame00002.png', 6, 95), stepTo('MovieFrame00003.png', 1, 96)],
    );

    const change = {
      brightness: {
        highest: 101,
        largestStep: 6,
        lowest: 95,
        mean: 98,
      },
      largest: 6,
      largestAt: 'MovieFrame00002.png',
      mean: 3,
    };

    assert.deepStrictEqual(report, {
      ...change,
      ...FRAMES,
      frames: 4,
      regions: [
        {
          ...change,
          column: 1,
          row: 1,
        },
      ],
    });
  });
});
