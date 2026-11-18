import { Result } from 'effect';
import { Base64 } from 'effect/encoding';

/**
 * Encodes bytes as standard, padded Base64 (RFC 4648).
 */
export const encodeBase64 = (data: Uint8Array): string => {
  return Base64.encode(data);
};

/**
 * Decodes Base64 text into bytes.
 * It is meant for text Studio encoded itself; malformed input raises the codec's `EncodingError` as a defect.
 */
export const decodeBase64 = (value: string): Uint8Array => {
  return Result.getOrThrow(Base64.decode(value));
};
