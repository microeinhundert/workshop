import { assert, describe, it } from '@effect/vitest';

import { int32, uint16, uint32 } from '#src/features/images/lib/big-endian.ts';

describe('Big-endian numbers', () => {
  it('writes the most significant byte first', () => {
    assert.deepStrictEqual(uint16(0x01_02), Uint8Array.of(1, 2));
    assert.deepStrictEqual(uint32(0x01_02_03_04), Uint8Array.of(1, 2, 3, 4));
    assert.deepStrictEqual(int32(-2), Uint8Array.of(255, 255, 255, 254));
  });
});
