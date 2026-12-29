import { Array, String } from 'effect';

/**
 * Decodes bytes as UTF-8, keeping a byte order mark, so that a text encodes back to the bytes it is decoded from.
 */
const DECODER = new TextDecoder('utf-8', {
  ignoreBOM: true,
});

/**
 * Encodes text as UTF-8.
 */
const ENCODER = new TextEncoder();

/**
 * The byte order mark a file may open with.
 */
const BYTE_ORDER_MARK = '\uFEFF';

/**
 * What a file holds, as text.
 */
export interface FileText {
  /**
   * Whether the text encodes back to the file's bytes: not where some of them are no UTF-8, which a text cannot hold.
   */
  readonly isFaithful: boolean;
  /**
   * The byte order mark the file opens with, empty where it has none.
   */
  readonly mark: string;
  /**
   * The text after the mark.
   */
  readonly text: string;
}

/**
 * Reads a file's bytes as text.
 */
export const fileText = (bytes: Uint8Array): FileText => {
  const decoded = DECODER.decode(bytes);
  const encoded = ENCODER.encode(decoded);
  const mark = String.startsWith(decoded, BYTE_ORDER_MARK) ? BYTE_ORDER_MARK : '';

  return {
    isFaithful:
      encoded.length === bytes.length &&
      Array.every(Array.fromIterable(encoded), (byte, index) => {
        return byte === bytes[index];
      }),
    mark,
    text: String.slice(decoded, String.length(mark)),
  };
};
