import { Array, Option } from 'effect';

/**
 * The eight bytes every PNG file starts with.
 */
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * The width and height of a PNG image from its header chunk (`IHDR`, right after the signature: its width at byte 16,
 * its height at byte 20, each four bytes big-endian), or none for bytes that are no PNG file.
 */
export const pngSize = (bytes: Uint8Array) => {
  const signed = Array.every(PNG_SIGNATURE, (byte, index) => {
    return bytes[index] === byte;
  });

  if (!signed || bytes.length < 24) {
    return Option.none();
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  return Option.some({
    height: view.getUint32(20),
    width: view.getUint32(16),
  });
};
