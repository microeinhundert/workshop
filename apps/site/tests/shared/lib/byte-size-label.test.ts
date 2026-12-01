import { assert, describe, it } from '@effect/vitest';
import { ByteSize, Schema } from 'effect';

import { byteSizeLabel } from '#src/shared/lib/byte-size-label.ts';

/**
 * Counts of bytes up to `Number.MAX_SAFE_INTEGER`, the most a size of a number of bytes can be.
 */
const ByteCount = Schema.Int.check(
  Schema.isBetween({
    maximum: Number.MAX_SAFE_INTEGER,
    minimum: 0,
  }),
);

/**
 * Counts of bytes from a pebibyte up, where a count times ten no longer fits a float exactly.
 */
const PebibyteCount = Schema.Int.check(
  Schema.isBetween({
    maximum: Number.MAX_SAFE_INTEGER,
    minimum: ByteSize.toNumberUnsafe(ByteSize.pebibytes(1)),
  }),
);

/**
 * The label `ByteSize.format` gives a count of bytes to one decimal in the system.
 */
const formatted = (bytes: number, system: 'binary' | 'decimal') => {
  return ByteSize.format(ByteSize.bytes(bytes), {
    precision: 1,
    system,
  });
};

describe('Byte size label', () => {
  it.prop(
    'labels a count of bytes in binary units as ByteSize.format does',
    {
      bytes: ByteCount,
    },
    ({ bytes }) => {
      assert.strictEqual(byteSizeLabel(bytes, 'binary'), formatted(bytes, 'binary'));
    },
  );

  it.prop(
    'labels a count of bytes in decimal units as ByteSize.format does',
    {
      bytes: ByteCount,
    },
    ({ bytes }) => {
      assert.strictEqual(byteSizeLabel(bytes, 'decimal'), formatted(bytes, 'decimal'));
    },
  );

  it.prop(
    'labels a count of bytes from a pebibyte up as ByteSize.format does, rounding exactly',
    {
      bytes: PebibyteCount,
    },
    ({ bytes }) => {
      assert.deepStrictEqual([byteSizeLabel(bytes, 'binary'), byteSizeLabel(bytes, 'decimal')], [formatted(bytes, 'binary'), formatted(bytes, 'decimal')]);
    },
  );

  it.each([
    {
      binary: '0 B',
      bytes: 0,
      decimal: '0 B',
    },
    {
      binary: '999 B',
      bytes: 999,
      decimal: '999 B',
    },
    {
      binary: '1023 B',
      bytes: 1023,
      decimal: '1 kB',
    },
    {
      binary: '77.6 KiB',
      bytes: 79_462,
      decimal: '79.5 kB',
    },
    {
      binary: '976.5 KiB',
      bytes: 999_950,
      decimal: '1 MB',
    },
    {
      binary: '1 MiB',
      bytes: 1_048_525,
      decimal: '1 MB',
    },
    {
      binary: '5 MiB',
      bytes: 5_249_999,
      decimal: '5.2 MB',
    },
    {
      binary: '2 PiB',
      bytes: 2_308_094_809_027_379,
      decimal: '2.3 PB',
    },
    {
      binary: '8 PiB',
      bytes: Number.MAX_SAFE_INTEGER,
      decimal: '9 PB',
    },
  ])('labels $bytes bytes as $binary and $decimal', ({ binary, bytes, decimal }) => {
    assert.deepStrictEqual([byteSizeLabel(bytes, 'binary'), byteSizeLabel(bytes, 'decimal')], [binary, decimal]);
    assert.deepStrictEqual([formatted(bytes, 'binary'), formatted(bytes, 'decimal')], [binary, decimal]);
  });
});
