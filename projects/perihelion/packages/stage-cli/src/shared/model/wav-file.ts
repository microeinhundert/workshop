import { Array } from 'effect';

/**
 * The largest sample of a WAV file: 16 bits with their sign.
 */
export const LOUDEST_SAMPLE = 32_767;

/**
 * How many bytes a sample has.
 */
const SAMPLE_BYTES = 2;

/**
 * A word of a WAV file's head.
 */
const word = (text: string): readonly number[] => {
  return [...new TextEncoder().encode(text)];
};

/**
 * A number of a WAV file's head in so many bytes, its lowest first.
 */
const numberIn = (bytes: number, value: number) => {
  return Array.makeBy(bytes, (index) => {
    return Math.floor(value / 256 ** index) % 256;
  });
};

/**
 * The head of a WAV file of one channel of 16-bit samples, so many a second, before so many bytes of them.
 */
const headOf = (sampleRate: number, soundBytes: number): readonly number[] => {
  const format = [...numberIn(2, 1), ...numberIn(2, 1), ...numberIn(4, sampleRate), ...numberIn(4, sampleRate * SAMPLE_BYTES), ...numberIn(2, SAMPLE_BYTES), ...numberIn(2, 8 * SAMPLE_BYTES)];
  const parts = [...word('WAVEfmt '), ...numberIn(4, format.length), ...format, ...word('data'), ...numberIn(4, soundBytes)];

  return [...word('RIFF'), ...numberIn(4, parts.length + soundBytes), ...parts];
};

/**
 * The samples of one channel, so many a second, as a WAV file.
 */
export const wavFile = (samples: Int16Array, sampleRate: number): Uint8Array => {
  // Every machine the stage runs on keeps the lowest byte of a number first, as a WAV file does.
  const sound = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  const head = headOf(sampleRate, sound.length);
  const file = new Uint8Array(head.length + sound.length);

  file.set(head);
  file.set(sound, head.length);

  return file;
};
