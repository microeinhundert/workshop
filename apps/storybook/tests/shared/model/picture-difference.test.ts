import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { pictureDifference } from '#src/shared/model/picture-difference.ts';

/**
 * A pixel by its red, its green and its blue.
 */
type Colour = readonly [number, number, number];

/**
 * A pixel of a grey ground.
 */
const GREY: Colour = [246, 246, 245];

/**
 * A picture of a hundred pixels, the first ones in one colour and the others grey.
 */
const picture = (colour: Colour, count: number): Uint8Array => {
  return Uint8Array.from(
    Array.flatMap(Array.range(1, 100), (pixel) => {
      return [...(pixel <= count ? colour : GREY), 255];
    }),
  );
};

/**
 * A picture whose first pixels have another colour, and whether it counts as different.
 */
interface ComparedCase {
  readonly colour: Colour;
  readonly count: number;
  readonly isDifferent: boolean;
  readonly title: string;
}

describe('The difference of two pictures', () => {
  it.each<ComparedCase>([
    {
      colour: [246, 246, 246],
      count: 100,
      isDifferent: false,
      title: 'passes one step in one channel, however often',
    },
    {
      colour: [245, 245, 244],
      count: 64,
      isDifferent: false,
      title: 'passes a handful of pixels the browser rounded the other way',
    },
    {
      colour: [245, 245, 244],
      count: 65,
      isDifferent: true,
      title: 'tells of a grey that is one step darker on more of them',
    },
    {
      colour: [244, 246, 245],
      count: 1,
      isDifferent: true,
      title: 'tells of a single pixel that is off by two steps',
    },
  ])('$title', ({ colour, count, isDifferent }) => {
    const kept = picture(GREY, 0);
    const drawn = picture(colour, count);

    assert.strictEqual(Option.isSome(pictureDifference(kept, drawn)), isDifferent);
    assert.strictEqual(Option.isSome(pictureDifference(drawn, kept)), isDifferent);
  });

  it('is painted in red where the pixels differ', () => {
    const painted = Option.map(pictureDifference(picture(GREY, 0), picture([0, 0, 0], 1)), (difference) => {
      return [...difference.painted.subarray(0, 8)];
    });

    assert.deepStrictEqual(painted, Option.some([255, 0, 0, 255, 0, 0, 0, 0]));
  });
});
