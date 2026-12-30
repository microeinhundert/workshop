import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { wavFile } from '#src/features/announcement/model/wav-file.ts';

/**
 * Reads the bytes of a stretch of a file as text.
 */
const textAt = (file: Uint8Array, from: number, to: number) => {
  return new TextDecoder().decode(file.subarray(from, to));
};

describe('wavFile', () => {
  it('writes the header of a file of one channel at 24 kHz with 16 bits a sample', () => {
    const file = wavFile(new Float32Array(10));
    const view = new DataView(file.buffer);

    assert.lengthOf(file, 64);
    assert.deepStrictEqual([textAt(file, 0, 4), textAt(file, 8, 16), textAt(file, 36, 40)], ['RIFF', 'WAVEfmt ', 'data']);
    assert.deepStrictEqual([view.getUint32(4, true), view.getUint32(16, true), view.getUint32(40, true)], [56, 16, 20]);
    assert.deepStrictEqual([view.getUint16(20, true), view.getUint16(22, true), view.getUint16(32, true), view.getUint16(34, true)], [1, 1, 2, 16]);
    assert.deepStrictEqual([view.getUint32(24, true), view.getUint32(28, true)], [24_000, 48_000]);
  });

  it('writes the samples from the quietest to the loudest, and nothing louder', () => {
    const file = wavFile(Float32Array.from([0, 1, -1, 0.5, 2, -2]));
    const view = new DataView(file.buffer);

    const samples = Array.map([44, 46, 48, 50, 52, 54], (offset) => {
      return view.getInt16(offset, true);
    });

    assert.deepStrictEqual(samples, [0, 32_767, -32_767, 16_384, 32_767, -32_767]);
  });
});
