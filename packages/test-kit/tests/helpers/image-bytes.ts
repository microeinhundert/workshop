/**
 * ASCII text of a byte range.
 */
export const ascii = (bytes: Uint8Array, start: number, end: number) => {
  return new TextDecoder().decode(bytes.subarray(start, end));
};

/**
 * The big-endian unsigned 32-bit number at an offset.
 */
export const readUint32 = (bytes: Uint8Array, offset: number) => {
  return new DataView(bytes.buffer, bytes.byteOffset).getUint32(offset);
};
