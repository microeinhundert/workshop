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

  it.each([
    {
      bytes: 0,
      binary: '0 B',
      decimal: '0 B',
    },
    {
      bytes: 999,
      binary: '999 B',
      decimal: '999 B',
    },
    {
      bytes: 1023,
      binary: '1023 B',
      decimal: '1 kB',
    },
    {
      bytes: 79_462,
      binary: '77.6 KiB',
      decimal: '79.5 kB',
    },
    {
      bytes: 999_950,
      binary: '976.5 KiB',
      decimal: '1 MB',
    },
    {
      bytes: 1_048_525,
      binary: '1 MiB',
      decimal: '1 MB',
    },
    {
      bytes: 5_249_999,
      binary: '5 MiB',
      decimal: '5.2 MB',
    },
    {
      bytes: Number.MAX_SAFE_INTEGER,
      binary: '8 PiB',
      decimal: '9 PB',
    },
  ])('labels $bytes bytes as $binary and $decimal', ({ binary, bytes, decimal }) => {
    assert.deepStrictEqual([byteSizeLabel(bytes, 'binary'), byteSizeLabel(bytes, 'decimal')], [binary, decimal]);
    assert.deepStrictEqual([formatted(bytes, 'binary'), formatted(bytes, 'decimal')], [binary, decimal]);
  });
});
