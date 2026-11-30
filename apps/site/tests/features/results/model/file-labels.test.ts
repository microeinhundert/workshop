import { assert, describe, it } from '@effect/vitest';
import { Array, ByteSize, Equal, Number, Option, pipe, Predicate, Schema, String } from 'effect';

import { formatDimensions, formatName, formatSize } from '#src/features/results/model/file-labels.ts';

/**
 * Bytes in a kilobyte.
 */
const KILOBYTE = ByteSize.toNumberUnsafe(ByteSize.kibibytes(1));

/**
 * Bytes in a megabyte.
 */
const MEGABYTE = ByteSize.toNumberUnsafe(ByteSize.mebibytes(1));

/**
 * Download sizes below one megabyte.
 */
const SmallSize = Schema.Int.check(
  Schema.isBetween({
    maximum: MEGABYTE - 1,
    minimum: 0,
  }),
);

/**
 * The number of whole kilobytes a size label states.
 */
const labelledKilobytes = (label: string) => {
  return pipe(label, String.match(/^(\d+) KB$/u), Option.flatMap(Array.get(1)), Option.flatMap(Number.parse));
};

/**
 * Whether a label states at least one kilobyte.
 */
const isAtLeastOne: Predicate.Predicate<number> = (kilobytes) => {
  return kilobytes >= 1;
};

/**
 * The check that the labelled kilobytes hold the whole size, so the label never understates it.
 */
const coversSize = (size: number): Predicate.Predicate<number> => {
  return (kilobytes) => {
    return kilobytes * KILOBYTE >= size;
  };
};

/**
 * The check that one kilobyte fewer would no longer hold the size, so the label is the smallest that covers it.
 */
const isTightFor = (size: number): Predicate.Predicate<number> => {
  return (kilobytes) => {
    return (kilobytes - 1) * KILOBYTE < size;
  };
};

/**
 * The check that the labelled kilobytes are the smallest number that covers the size.
 */
const isSmallestCover = (size: number): Predicate.Predicate<number> => {
  return pipe(isAtLeastOne, Predicate.and(coversSize(size)), Predicate.and(Predicate.or(Equal.equals(1), isTightFor(size))));
};

describe('File labels', () => {
  it.prop(
    'labels a download below one megabyte with the kilobytes it occupies, at least one',
    {
      size: SmallSize,
    },
    ({ size }) => {
      return Option.exists(labelledKilobytes(formatSize(size)), (kilobytes) => {
        return isSmallestCover(size)(kilobytes);
      });
    },
  );

  it.each([
    {
      bytes: MEGABYTE,
      label: '1.0 MB',
    },
    {
      bytes: 2_621_440,
      label: '2.5 MB',
    },
  ])('labels a download of $bytes bytes in megabytes as $label', ({ bytes, label }) => {
    assert.strictEqual(formatSize(bytes), label);
  });

  it.each([
    {
      mime: 'image/png',
      name: 'PNG',
    },
    {
      mime: 'image/webp',
      name: 'WebP',
    },
    {
      mime: 'image/gif',
      name: 'image',
    },
  ])('names the $mime format as $name', ({ mime, name }) => {
    assert.strictEqual(formatName(mime), name);
  });

  it('labels an image of 1536 by 2048 pixels as 1536 × 2048 px', () => {
    assert.strictEqual(
      formatDimensions({
        height: 2048,
        width: 1536,
      }),
      '1536 × 2048 px',
    );
  });
});
