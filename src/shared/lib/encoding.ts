import { Base64 } from 'effect/encoding';

/**
 * Encodes bytes as standard, padded Base64 (RFC 4648).
 */
export const encodeBase64 = (data: Uint8Array): string => {
  return Base64.encode(data);
};

/**
 * Decodes Base64 text into bytes.
 * Malformed input raises a `DOMException` from `atob`; it is meant for text Studio encoded itself.
 */
export const decodeBase64 = (value: string): Uint8Array => {
  return Uint8Array.from(atob(value), (character) => {
    return character.codePointAt(0) ?? 0;
  });
};
