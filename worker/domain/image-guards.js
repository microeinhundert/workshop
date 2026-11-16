import { requireImageRole } from './guards.js';
import { ValidationError } from './errors.js';

export function imageDimensions(data, mime) {
  if (mime === 'image/png' && data.length > 24 && data[0] === 137 && data[1] === 80) {
    const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
    return [v.getUint32(16), v.getUint32(20)];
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
        return [data[i + 5] * 256 + data[i + 6], data[i + 3] * 256 + data[i + 4]];
      if (len < 2) break;
      i += len;
    }
  }
  throw new ValidationError('Use a valid JPEG or PNG image');
}

export function requireImageFormat(role, mime) {
  requireImageRole(role);
  if (!['image/jpeg', 'image/png'].includes(mime))
    throw new ValidationError('Invalid image format');
}
export function requireImageDimensions(width, height) {
  if (width < 256 || height < 256 || width * height > 16000000)
    throw new ValidationError(
      'Images must be at least 256×256 and at most 16 megapixels',
    );
}
