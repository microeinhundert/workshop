/**
 * Big-endian 16-bit unsigned integer, the byte order of JPEG segment lengths.
 */
export const uint16 = (value: number) => {
  const bytes = new Uint8Array(2);
  new DataView(bytes.buffer).setUint16(0, value);

  return bytes;
};

/**
 * Big-endian 32-bit unsigned integer, the byte order of PNG chunks and ICC profiles.
 */
export const uint32 = (value: number) => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);

  return bytes;
};

/**
 * Big-endian 32-bit signed integer, the storage of ICC fixed-point numbers.
 */
export const int32 = (value: number) => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setInt32(0, value);

  return bytes;
};
