import { Result } from 'effect';
import { requireImageRole } from './guards.ts';
import { ValidationError } from './errors.ts';

export function imageDimensions(data: Uint8Array, mime: string) {
  if (
    mime === 'image/png' &&
    data.length >= 45 &&
    [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => data[index] === byte) &&
    new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(8) === 13 &&
    String.fromCharCode(...data.subarray(12, 16)) === 'IHDR'
  ) {
    const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
    return Result.succeed([v.getUint32(16), v.getUint32(20)] as const);
  }
  if (mime === 'image/jpeg' && data[0] === 255 && data[1] === 216) {
    let i = 2;
    while (i + 9 < data.length) {
      if (data[i++] !== 255) continue;
      const marker = data[i++];
      if (marker === 217 || marker === 218) break;
      if (marker === 216 || marker === 0) continue;
      const len = data[i] * 256 + data[i + 1];
      if ([192, 193, 194].includes(marker))
        return Result.succeed([
          data[i + 5] * 256 + data[i + 6],
          data[i + 3] * 256 + data[i + 4],
        ] as const);
      if (len < 2) break;
      i += len;
    }
  }
  return Result.fail(new ValidationError('Use a valid JPEG or PNG image'));
}

export function requireImageFormat(role: string, mime: string) {
  return Result.gen(function* () {
    yield* requireImageRole(role);
    if (!['image/jpeg', 'image/png'].includes(mime))
      return yield* Result.fail(new ValidationError('Invalid image format'));
  });
}
export const requireImageDimensions = (width: number, height: number) =>
  width >= 256 && height >= 256 && width * height <= 16000000
    ? Result.succeed(undefined)
    : Result.fail(
        new ValidationError(
          'Images must be at least 256×256 and at most 16 megapixels',
        ),
      );
