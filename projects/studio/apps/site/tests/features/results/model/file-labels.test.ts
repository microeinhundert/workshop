import { assert, describe, it } from '@effect/vitest';
import { ByteSize, Schema } from 'effect';

import { downloadLabel, formatDimensions, formatName, formatSize } from '#src/features/results/model/file-labels.ts';

/**
 * Download sizes up to 8 MiB, in bytes.
 */
const DownloadSize = Schema.Int.check(
  Schema.isBetween({
    maximum: ByteSize.toNumberUnsafe(ByteSize.mebibytes(8)),
    minimum: 0,
  }),
);

/**
 * A size label in KiB or MiB with at most one decimal.
 */
const BINARY_LABEL = /^\d+(?:\.\d)? (?:KiB|MiB)$/u;

describe('File labels', () => {
  it.prop(
    'labels a download in KiB or MiB with at most one decimal',
    {
      size: DownloadSize,
    },
    ({ size }) => {
      return BINARY_LABEL.test(formatSize(size));
    },
  );

  it.each([
    {
      bytes: 0,
      label: '1 KiB',
    },
    {
      bytes: 1,
      label: '1 KiB',
    },
    {
      bytes: 79_462,
      label: '77.6 KiB',
    },
    {
      bytes: 1_048_524,
      label: '1023.9 KiB',
    },
    {
      bytes: 1_048_525,
      label: '1 MiB',
    },
    {
      bytes: 2_621_440,
      label: '2.5 MiB',
    },
  ])('labels a download of $bytes bytes as $label', ({ bytes, label }) => {
    assert.strictEqual(formatSize(bytes), label);
  });

  it('labels a count that is no size of bytes as the smallest size', () => {
    assert.deepStrictEqual([formatSize(-1), formatSize(1.5)], ['1 KiB', '1 KiB']);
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

  it('calls the download of an image by its format', () => {
    assert.strictEqual(downloadLabel('PNG'), 'Download PNG');
  });
});
