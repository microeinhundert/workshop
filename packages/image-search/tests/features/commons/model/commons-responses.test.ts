import { assert, describe, it } from '@effect/vitest';
import { Array, Option, Schema } from 'effect';

import { CommonsImageInfoSchema } from '#src/features/commons/model/commons-responses.ts';

/**
 * Reads Commons' `imageinfo` of one file, none when it does not decode.
 */
const decodeImageInfo = Schema.decodeUnknownOption(CommonsImageInfoSchema);

/**
 * The image information of a file of the given size in bytes.
 */
const imageInfoOfSize = (size: number) => {
  return {
    descriptionurl: 'https://commons.wikimedia.org/wiki/File:A.jpg',
    height: 600,
    mime: 'image/jpeg',
    size,
    url: 'https://upload.wikimedia.org/a.jpg',
    width: 800,
  };
};

describe('Commons image information', () => {
  it("takes a file's size of zero bytes or more and refuses a negative one", () => {
    const decoded = [decodeImageInfo(imageInfoOfSize(0)), decodeImageInfo(imageInfoOfSize(2_000_000)), decodeImageInfo(imageInfoOfSize(-1))];

    assert.deepStrictEqual(Array.map(decoded, Option.isSome), [true, true, false]);
  });
});
