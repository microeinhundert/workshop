import { Array, Duration, Number } from 'effect';

import { VOICE_RATE } from '#src/features/announcement/model/dry-voice.ts';

/**
 * How many bytes one sample takes.
 */
const SAMPLE_BYTES = 2;

/**
 * How many bytes come before the samples.
 */
const HEADER_BYTES = 44;

/**
 * How many bytes of the file its size in the header leaves out: the mark and that size.
 */
const UNCOUNTED_BYTES = 8;

/**
 * The largest sample of 16 bits.
 */
const LOUDEST = 32_767;

/**
 * A number of the header.
 */
interface HeaderField {
  /**
   * Its first byte.
   */
  readonly at: number;
  readonly value: number;
}

/**
 * The numbers of the header that take two bytes: plain samples, one channel, the bytes and the bits of a sample.
 */
const SHORT_FIELDS: readonly HeaderField[] = [
  { at: 20, value: 1 },
  { at: 22, value: 1 },
  {
    at: 32,
    value: SAMPLE_BYTES,
  },
  { at: 34, value: 16 },
];

/**
 * The numbers of the header that take four bytes: the size of the file, that of the description of the samples, the
 * samples and the bytes of a second, and the size of the samples.
 */
const longFields = (dataBytes: number): readonly HeaderField[] => {
  return [
    {
      at: 4,
      value: HEADER_BYTES + dataBytes - UNCOUNTED_BYTES,
    },
    { at: 16, value: 16 },
    {
      at: 24,
      value: VOICE_RATE,
    },
    {
      at: 28,
      value: VOICE_RATE * SAMPLE_BYTES,
    },
    {
      at: 40,
      value: dataBytes,
    },
  ];
};

/**
 * How long the sound of a file that {@link wavFile} wrote lasts, by the size of the file in bytes.
 */
export const soundLength = (fileBytes: number): Duration.Duration => {
  return Duration.seconds(Number.max(fileBytes - HEADER_BYTES, 0) / SAMPLE_BYTES / VOICE_RATE);
};

/**
 * The marks of the header, with blanks where its numbers stand.
 */
const MARKS = 'RIFF    WAVEfmt                     data    ';

/**
 * Writes a sound of one channel as a WAV file with 16 bits a sample. A sample beyond the loudest is cut to it.
 */
export const wavFile = (samples: Float32Array): Uint8Array<ArrayBuffer> => {
  const dataBytes = samples.length * SAMPLE_BYTES;
  const file = new Uint8Array(HEADER_BYTES + dataBytes);
  const view = new DataView(file.buffer);

  new TextEncoder().encodeInto(MARKS, file);
  Array.forEach(SHORT_FIELDS, ({ at, value }) => {
    view.setUint16(at, value, true);
  });
  Array.forEach(longFields(dataBytes), ({ at, value }) => {
    view.setUint32(at, value, true);
  });
  samples.forEach((sample, index) => {
    const heard = Number.clamp(sample, {
      maximum: 1,
      minimum: -1,
    });

    view.setInt16(HEADER_BYTES + index * SAMPLE_BYTES, Math.round(heard * LOUDEST), true);
  });

  return file;
};
