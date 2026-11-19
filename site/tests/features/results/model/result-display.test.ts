import { describe, it } from '@effect/vitest';
import { Array, Option, Schema, String } from 'effect';
import { expect } from 'vite-plus/test';

import { formatName, formatSize } from '@/features/results/model/result-display';

/**
 * Bytes in a kilobyte.
 */
const KILOBYTE = 1024;

/**
 * Bytes in a megabyte.
 */
const MEGABYTE = 1_048_576;

/**
 * Download sizes below one megabyte.
 */
const SmallSize = Schema.Int.check(Schema.isBetween({ maximum: MEGABYTE - 1, minimum: 0 }));

/**
 * The number of whole kilobytes a size label states.
 */
const labelledKilobytes = (label: string) => {
  return Option.map(Option.flatMap(String.match(/^(\d+) KB$/u)(label), Array.get(1)), Number);
};

describe('Download sizes', () => {
  it.prop('labels a download below one megabyte with the kilobytes it occupies, at least one', { size: SmallSize }, ({ size }) => {
    return Option.exists(labelledKilobytes(formatSize(size)), (kilobytes) => {
      return kilobytes >= 1 && kilobytes * KILOBYTE >= size && (kilobytes === 1 || (kilobytes - 1) * KILOBYTE < size);
    });
  });

  it.each([
    [MEGABYTE, '1.0 MB'],
    [2_621_440, '2.5 MB'],
  ])('labels a download of %d bytes in megabytes as %s', (bytes, label) => {
    expect(formatSize(bytes)).toBe(label);
  });
});

describe('Result formats', () => {
  it.each([
    ['image/png', 'PNG'],
    ['image/webp', 'WebP'],
    ['image/gif', 'image'],
  ])('names %s as %s', (mime, name) => {
    expect(formatName(mime)).toBe(name);
  });
});
