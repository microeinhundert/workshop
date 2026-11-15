function imageDimensions(data, mime) {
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
  throw Error('Use a valid JPEG or PNG image');
}

export class ImageUpload {
  constructor({ role, mime, data }) {
    if (
      !['scene', 'person'].includes(role) ||
      !['image/jpeg', 'image/png'].includes(mime)
    )
      throw Error('Invalid image role or format');
    const [width, height] = imageDimensions(data, mime);
    if (width < 256 || height < 256 || width * height > 16000000)
      throw Error('Images must be at least 256×256 and at most 16 megapixels');
    Object.assign(this, { role, mime, data, width, height });
  }
  reference(id) {
    return { id, mime: this.mime, width: this.width, height: this.height };
  }
}
export { imageDimensions };
