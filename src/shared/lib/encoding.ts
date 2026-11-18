import { Array } from 'effect';

const ENCODE_CHUNK_SIZE = 8192;

/** Encodes bytes as Base64 without overflowing the argument limit of `String.fromCodePoint`. */
export const encodeBase64 = (data: Uint8Array): string => {
  const chunks = Array.makeBy(Math.ceil(data.length / ENCODE_CHUNK_SIZE), (index) => {
    const offset = index * ENCODE_CHUNK_SIZE;
    return String.fromCodePoint(...data.subarray(offset, offset + ENCODE_CHUNK_SIZE));
  });
  return btoa(chunks.join(''));
};

/** Decodes Base64 into bytes. */
export const decodeBase64 = (value: string): Uint8Array => {
  return Uint8Array.from(atob(value), (character) => {
    return character.codePointAt(0) ?? 0;
  });
};
